import { ConvexError, v } from "convex/values";
import { mutation, internalMutation } from "../../_generated/server";
import type { MutationCtx } from "../../_generated/server";
import type { Id } from "../../_generated/dataModel";
import { internal } from "../../_generated/api";
import {
  abortStream,
  createThread,
  listStreams,
  saveMessage,
} from "@convex-dev/agent";
import { components } from "../../_generated/api";
import { authComponent } from "../../lib/betterAuth";
import {
  chatImageStyleOptionsValidator,
  chatVideoStyleOptionsValidator,
} from "./chatMediaValidators";
import {
  attachMediaProcessingPlaceholder,
  buildMediaFailedContent,
  buildMediaResponseContent,
  patchAgentMessageContent,
} from "./chatMediaPlaceholders";
import {
  calculateRelationshipLevel,
  calculateCompatibilityScore,
  createAIProfileAgent,
} from "./agent";
import { canUserAccessChat } from "../credits/access";
import { CREDITS_PRICING } from "../credits/pricing";
import { incrementDailyMissionMetric } from "../credits/missions";
import { getUtcDateKey } from "../credits/queries";
import { getRelationshipStage } from "./relationship";
import { r2 } from "../../uploads";
import { rateLimiter } from "../../lib/rateLimit";
import {
  isReservedPublicProfileUsername,
  normalizePublicProfileUsername,
} from "./publicProfileUsernames";

const TEXT_MESSAGE_CREDIT_COST = 1;
const CHAT_IMAGE_REQUEST_CREDIT_COST = 5;
const CHAT_VIDEO_CREDIT_COSTS = { 5: 200, 10: 400, 15: 600 } as const;
const DEFAULT_CHAT_VIDEO_DURATION = 5;

type ChatVideoDuration = keyof typeof CHAT_VIDEO_CREDIT_COSTS;

function normalizeChatVideoDuration(
  duration: number | undefined,
): ChatVideoDuration | undefined {
  return duration === 5 || duration === 10 || duration === 15
    ? duration
    : undefined;
}

async function getChatVideoDurationForUser(
  ctx: MutationCtx,
  userId: string,
): Promise<ChatVideoDuration> {
  const preferences = await ctx.db
    .query("userPreferences")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();

  return (
    normalizeChatVideoDuration(preferences?.videoDuration) ??
    DEFAULT_CHAT_VIDEO_DURATION
  );
}

function isLikelyChatVideoRequest(content: string) {
  const normalized = content.toLowerCase().trim();

  return [
    /\b(send|show|give|get|see|make|create|generate|record|film|share)\b[\s\S]{0,80}\b(video|clip|reel|movie|footage)\b/,
    /\b(can|could|would|will)\s+(you|u|i)\b[\s\S]{0,80}\b(video|clip|reel|movie|footage)\b/,
    /\b(new|another|more|your|ur)\b[\s\S]{0,40}\b(video|clip|reel|movie|footage)\b/,
    /\b(video|clip|reel|movie|footage)\b[\s\S]{0,40}\b(please|pls|plz|rn|now|of you|from you|for me|your|ur)\b/,
    /^\s*(video|clip|reel|movie|footage)\??\s*$/,
    /\b(send|show|make|create)\b[\s\S]{0,80}\b(move|moving|dance|dancing|walk|walking|wave|waving)\b[\s\S]{0,40}\b(video|clip|reel|yourself|you)\b/,
  ].some((pattern) => pattern.test(normalized));
}

function isLikelyChatImageRequest(content: string) {
  const normalized = content.toLowerCase().trim();

  if (isLikelyChatVideoRequest(normalized)) {
    return false;
  }

  return [
    /\b(send|show|give|get|see|take|snap|share|make|create|generate)\b[\s\S]{0,80}\b(selfie|photo|picture|pic|image|shot|snap)\b/,
    /\b(can|could|would|will)\s+(you|u|i)\b[\s\S]{0,80}\b(selfie|photo|picture|pic|image|shot|snap)\b/,
    /\b(new|another|more|your|ur)\b[\s\S]{0,40}\b(selfie|photo|picture|pic|image|shot|snap)\b/,
    /\b(selfie|photo|picture|pic|image|shot|snap)\b[\s\S]{0,40}\b(please|pls|plz|rn|now|of you|from you|for me|your|ur)\b/,
    /^\s*(selfie|photo|picture|pic|image|shot|snap)\??\s*$/,
  ].some((pattern) => pattern.test(normalized));
}

async function saveMediaCreditsRequiredMessage(
  ctx: Parameters<typeof saveMessage>[0],
  args: {
    threadId: string;
    userId: string;
    agentName: string;
    action: "image_request" | "video_request";
    requiredCredits: number;
    currentCredits: number;
    promptMessageId?: string;
  },
) {
  await saveMessage(ctx, components.agent, {
    threadId: args.threadId,
    userId: args.userId,
    message: {
      role: "assistant",
      content: JSON.stringify({
        type: "credits_required",
        action: args.action,
        requiredCredits: args.requiredCredits,
        currentCredits: args.currentCredits,
        message: `You need at least ${args.requiredCredits} credits for this request.`,
      }),
    },
    agentName: args.agentName,
    ...(args.promptMessageId ? { promptMessageId: args.promptMessageId } : {}),
  });
}

/**
 * Start a new conversation with an AI profile.
 * Creates an Agent thread and links it to the conversation.
 */
export const startConversation = mutation({
  args: {
    aiProfileId: v.id("aiProfiles"),
    grantFreeMessages: v.optional(v.boolean()),
  },
  returns: v.id("aiConversations"),
  handler: async (ctx, { aiProfileId, grantFreeMessages }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const profile = await ctx.db.get(aiProfileId);
    if (!profile || profile.status !== "active") {
      throw new Error("Profile not found");
    }

    const existingConversation = await ctx.db
      .query("aiConversations")
      .withIndex("by_user_and_profile", (q) =>
        q.eq("userId", user._id).eq("aiProfileId", aiProfileId),
      )
      .first();

    if (existingConversation) {
      return existingConversation._id;
    }

    const threadId = await createThread(ctx, components.agent, {
      userId: user._id,
      title: `Chat with ${profile.name}`,
      summary: `Conversation with AI profile ${profile.name}`,
    });

    const conversationId = await ctx.db.insert("aiConversations", {
      threadId,
      userId: user._id,
      aiProfileId,
      relationshipLevel: 1,
      compatibilityScore: 60,
      messageCount: 0,
      lastMessageAt: Date.now(),
      profileName: profile.name,
      profileAvatarImageKey: profile.avatarImageKey,
      openingMessageStatus: "pending",
      freeThoughtPeeksRemaining: 1,
      proactiveEnabled: true,
      ...(grantFreeMessages
        ? { freeMessagesRemaining: CREDITS_PRICING.ONBOARDING_FREE_MESSAGES }
        : {}),
    });

    await ctx.scheduler.runAfter(
      0,
      internal.features.ai.actions.generateOpeningMessage,
      { conversationId },
    );

    return conversationId;
  },
});

export const finalizeOpeningMessage = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
    preview: v.string(),
    status: v.union(v.literal("ready"), v.literal("failed")),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId, preview, status }) => {
    const conversation = await ctx.db.get(conversationId);
    if (!conversation) {
      return null;
    }

    await ctx.db.patch(conversationId, {
      openingMessageStatus: status,
      lastMessageAt: Date.now(),
      lastMessagePreview: preview,
      lastMessageRole: "assistant",
    });
    return null;
  },
});

/**
 * Send a message in a conversation.
 * Saves user message and schedules async AI response.
 */
export const sendMessage = mutation({
  args: {
    conversationId: v.id("aiConversations"),
    content: v.string(),
    platform: v.optional(
      v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
    ),
  },
  returns: v.object({ messageId: v.string() }),
  handler: async (ctx, { conversationId, content, platform }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      throw new Error("Conversation not found");
    }

    // Get user profile to check/deduct credits
    const profile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();

    if (!profile) {
      throw new Error("User profile not found");
    }

    const currentCredits = profile.credits ?? 0;
    const messageCost = TEXT_MESSAGE_CREDIT_COST;
    const imageCost = CHAT_IMAGE_REQUEST_CREDIT_COST;
    const videoCost =
      CHAT_VIDEO_CREDIT_COSTS[await getChatVideoDurationForUser(ctx, user._id)];
    const isVideoRequest = isLikelyChatVideoRequest(content);
    const isImageRequest = isLikelyChatImageRequest(content);
    const isMediaRequest = isVideoRequest || isImageRequest;
    const mediaCost = isVideoRequest ? videoCost : imageCost;
    const isPremium = Boolean(profile.isPremium);
    const hasChatAccess = await canUserAccessChat(
      ctx,
      user._id,
      currentCredits,
      isPremium,
    );
    if (!hasChatAccess) {
      throw new Error("Premium required");
    }

    const today = getUtcDateKey(0);
    const dailyUsedToday =
      profile.dailyFreeMessagesDate === today
        ? (profile.dailyFreeMessagesUsed ?? 0)
        : 0;
    const hasDailyFreeAllowance =
      !isMediaRequest &&
      !isPremium &&
      dailyUsedToday < CREDITS_PRICING.DAILY_FREE_MESSAGES;
    const freeMessagesRemaining = conversation.freeMessagesRemaining ?? 0;
    const usesOnboardingFreeMessage =
      !isMediaRequest && !isPremium && freeMessagesRemaining > 0;
    const usesDailyFreeMessage =
      !isMediaRequest &&
      !isPremium &&
      !usesOnboardingFreeMessage &&
      hasDailyFreeAllowance;
    const isTextFreeForUser =
      !isMediaRequest &&
      (isPremium || usesOnboardingFreeMessage || usesDailyFreeMessage);

    if (!isTextFreeForUser && currentCredits < messageCost) {
      throw new Error("Insufficient credits");
    }

    // Get AI profile data now to pass to action (avoids re-fetch)
    const aiProfile = await ctx.db.get(conversation.aiProfileId);
    if (!aiProfile) {
      throw new Error("AI profile not found");
    }

    // Save user message using Agent component
    const { messageId } = await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId: user._id,
      prompt: content,
    });

    // Update conversation stats
    const newMessageCount = conversation.messageCount + 1;
    const previousLevel = conversation.relationshipLevel;
    const newLevel = calculateRelationshipLevel(newMessageCount);
    const didLevelUp = newLevel > previousLevel;
    const newScore = calculateCompatibilityScore(
      conversation.compatibilityScore,
      newMessageCount,
    );

    await ctx.db.patch(conversationId, {
      messageCount: newMessageCount,
      lastMessageAt: Date.now(),
      relationshipLevel: newLevel,
      compatibilityScore: newScore,
      lastMessagePreview: content,
      lastMessageRole: "user",
      pendingPromptMessageId:
        isMediaRequest && currentCredits < mediaCost ? null : messageId,
      ...(usesOnboardingFreeMessage
        ? { freeMessagesRemaining: freeMessagesRemaining - 1 }
        : {}),
    });

    if (isMediaRequest && currentCredits < mediaCost) {
      await saveMediaCreditsRequiredMessage(ctx, {
        threadId: conversation.threadId,
        userId: user._id,
        agentName: aiProfile.name,
        action: isVideoRequest ? "video_request" : "image_request",
        requiredCredits: mediaCost,
        currentCredits,
        promptMessageId: messageId,
      });

      return { messageId };
    }

    let updatedCredits = currentCredits;
    const profilePatch: Record<string, unknown> = {};

    if (!isMediaRequest && !isTextFreeForUser) {
      updatedCredits = currentCredits - messageCost;
      profilePatch.credits = updatedCredits;
    }

    if (usesDailyFreeMessage) {
      profilePatch.dailyFreeMessagesDate = today;
      profilePatch.dailyFreeMessagesUsed = dailyUsedToday + 1;
    }

    if (didLevelUp) {
      const stage = getRelationshipStage(newLevel);
      const levelUpBonus = isPremium
        ? CREDITS_PRICING.LEVEL_UP_BONUS_CREDITS
        : CREDITS_PRICING.LEVEL_UP_BONUS_FREE_CREDITS;
      updatedCredits += levelUpBonus;
      profilePatch.credits = updatedCredits;

      await saveMessage(ctx, components.agent, {
        threadId: conversation.threadId,
        userId: user._id,
        message: {
          role: "assistant",
          content: JSON.stringify({
            type: "level_up",
            level: newLevel,
            stageName: stage.name,
            bonusCredits: levelUpBonus,
          }),
        },
        agentName: aiProfile.name,
      });
    }

    if (Object.keys(profilePatch).length > 0) {
      await ctx.db.patch(profile._id, profilePatch);
    }

    await incrementDailyMissionMetric(ctx, user._id, "messagesSent", 1);

    // Schedule async AI response generation with pre-fetched data
    await ctx.scheduler.runAfter(
      0,
      internal.features.ai.actions.generateResponse,
      {
        conversationId,
        promptMessageId: messageId,
        threadId: conversation.threadId,
        userId: user._id,
        aiProfileId: conversation.aiProfileId,
        promptContent: content,
        platform,
      },
    );

    return { messageId };
  },
});

const TEASER_PHOTO_CAPTIONS = [
  "Just took this for you... want to see?",
  "Sneak peek just for you. Tap to unlock it.",
  "Caught a moment I only wanted to share with you.",
  "I probably shouldn't send this, but here you go.",
  "Something I've been wanting to show you.",
] as const;

const TEASER_VOICE_PREVIEWS = [
  "Hey... I probably shouldn't say this out loud, but",
  "Okay wait, I had to send you a voice note because",
  "Just you and me for a second... I was thinking",
  "Don't laugh, I recorded this twice before sending",
] as const;

const TEASER_VOICE_DURATIONS = [7, 8, 9, 10, 11] as const;

async function insertOpeningTeaserPack(
  ctx: MutationCtx,
  conversationId: Id<"aiConversations">,
): Promise<boolean> {
  const conversation = await ctx.db.get(conversationId);
  if (!conversation || conversation.hasSentTeaserPhoto) {
    return false;
  }

  const userProfile = await ctx.db
    .query("profile")
    .withIndex("by_auth_user_id", (q) =>
      q.eq("authUserId", conversation.userId),
    )
    .unique();
  if (userProfile?.isPremium) {
    return false;
  }

  const aiProfile = await ctx.db.get(conversation.aiProfileId);
  if (!aiProfile || aiProfile.status !== "active") {
    return false;
  }

  const imageKeys = aiProfile.profileImageKeys ?? [];
  const imageKey =
    imageKeys.find((key) => key !== aiProfile.avatarImageKey) ?? imageKeys[0];

  const seed = conversationId.charCodeAt(conversationId.length - 1);
  const caption = TEASER_PHOTO_CAPTIONS[seed % TEASER_PHOTO_CAPTIONS.length];
  const previewText =
    TEASER_VOICE_PREVIEWS[seed % TEASER_VOICE_PREVIEWS.length];
  const durationSec =
    TEASER_VOICE_DURATIONS[seed % TEASER_VOICE_DURATIONS.length];

  await ctx.db.patch(conversationId, {
    hasSentTeaserPhoto: true,
    lastMessageAt: Date.now(),
    lastMessagePreview: imageKey
      ? "Sent a private photo & voice note"
      : "Sent a private voice note",
    lastMessageRole: "assistant",
  });

  if (imageKey) {
    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId: conversation.userId,
      message: {
        role: "assistant",
        content: JSON.stringify({
          type: "teaser_photo",
          profileId: conversation.aiProfileId,
          imageKey,
          caption,
        }),
      },
      agentName: aiProfile.name,
    });
  }

  await saveMessage(ctx, components.agent, {
    threadId: conversation.threadId,
    userId: conversation.userId,
    message: {
      role: "assistant",
      content: JSON.stringify({
        type: "teaser_voice",
        durationSec,
        previewText,
        label: "Private voice note",
      }),
    },
    agentName: aiProfile.name,
  });

  return true;
}

/**
 * Drops a blurred private photo and locked voice note right after the
 * companion's opening text for free users. Sent at most once per chat.
 */
export const saveOpeningTeaserPack = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId }) => {
    await insertOpeningTeaserPack(ctx, conversationId);
    return null;
  },
});

/**
 * Ensures older free conversations opened after rollout also receive
 * the blurred private photo and locked voice note once.
 */
export const ensureOpeningTeasers = mutation({
  args: {
    conversationId: v.id("aiConversations"),
  },
  returns: v.boolean(),
  handler: async (ctx, { conversationId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      return false;
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      return false;
    }

    return await insertOpeningTeaserPack(ctx, conversationId);
  },
});

/**
 * Drops a blurred teaser photo into a free user's conversation to create
 * desire for Pro. Sent at most once per conversation.
 */
export const saveTeaserPhotoMessage = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId }) => {
    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.hasSentTeaserPhoto) {
      return null;
    }

    const userProfile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) =>
        q.eq("authUserId", conversation.userId),
      )
      .unique();
    if (userProfile?.isPremium) {
      return null;
    }

    const aiProfile = await ctx.db.get(conversation.aiProfileId);
    if (!aiProfile || aiProfile.status !== "active") {
      return null;
    }

    const imageKeys = aiProfile.profileImageKeys ?? [];
    const imageKey =
      imageKeys.find((key) => key !== aiProfile.avatarImageKey) ??
      imageKeys[0];
    if (!imageKey) {
      return null;
    }

    const caption =
      TEASER_PHOTO_CAPTIONS[
        conversationId.length % TEASER_PHOTO_CAPTIONS.length
      ];

    await ctx.db.patch(conversationId, {
      hasSentTeaserPhoto: true,
      lastMessageAt: Date.now(),
      lastMessagePreview: "Sent a private photo",
      lastMessageRole: "assistant",
    });

    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId: conversation.userId,
      message: {
        role: "assistant",
        content: JSON.stringify({
          type: "teaser_photo",
          profileId: conversation.aiProfileId,
          imageKey,
          caption,
        }),
      },
      agentName: aiProfile.name,
    });

    return null;
  },
});

export const retryFailedResponse = mutation({
  args: {
    conversationId: v.id("aiConversations"),
    promptMessageId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId, promptMessageId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      throw new Error("Conversation not found");
    }

    const promptMessages = await ctx.runQuery(
      components.agent.messages.getMessagesByIds,
      { messageIds: [promptMessageId] },
    );
    const promptMessage = promptMessages[0];

    if (
      !promptMessage ||
      promptMessage.threadId !== conversation.threadId ||
      promptMessage.userId !== user._id ||
      promptMessage.message?.role !== "user"
    ) {
      throw new Error("Message not found");
    }

    const pendingMessages = await ctx.runQuery(
      components.agent.messages.listMessagesByThreadId,
      {
        threadId: conversation.threadId,
        order: "desc",
        statuses: ["pending"],
        paginationOpts: { numItems: 10, cursor: null },
      },
    );

    if (pendingMessages.page.length > 0) {
      throw new Error("AI response already in progress");
    }

    await ctx.db.patch(conversationId, {
      pendingPromptMessageId: promptMessageId,
    });

    await ctx.scheduler.runAfter(
      0,
      internal.features.ai.actions.generateResponse,
      {
        conversationId,
        promptMessageId,
        threadId: conversation.threadId,
        userId: user._id,
        aiProfileId: conversation.aiProfileId,
      },
    );

    return null;
  },
});

export const stopResponse = mutation({
  args: {
    conversationId: v.id("aiConversations"),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      throw new Error("Conversation not found");
    }

    const promptMessageId = conversation.pendingPromptMessageId ?? null;
    if (!promptMessageId) {
      return null;
    }

    const cancelledPromptMessageIds = Array.from(
      new Set([
        ...(conversation.cancelledPromptMessageIds ?? []),
        promptMessageId,
      ]),
    );

    await ctx.db.patch(conversationId, {
      cancelledPromptMessageIds,
    });

    const activeStreams = await listStreams(ctx, components.agent, {
      threadId: conversation.threadId,
      includeStatuses: ["streaming"],
    });

    const latestStream = activeStreams.sort(
      (left, right) => right.order - left.order,
    )[0];

    if (latestStream) {
      await abortStream(ctx, components.agent, {
        threadId: conversation.threadId,
        order: latestStream.order,
        reason: "user_stop",
      });
    }

    return null;
  },
});

export const finalizePendingPromptState = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
    promptMessageId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId, promptMessageId }) => {
    const conversation = await ctx.db.get(conversationId);
    if (!conversation) {
      return null;
    }

    const cancelledPromptMessageIds = (
      conversation.cancelledPromptMessageIds ?? []
    ).filter((messageId) => messageId !== promptMessageId);

    await ctx.db.patch(conversationId, {
      pendingPromptMessageId:
        conversation.pendingPromptMessageId === promptMessageId
          ? null
          : conversation.pendingPromptMessageId,
      cancelledPromptMessageIds,
    });

    return null;
  },
});

/**
 * Create a new AI profile (user-created character).
 */
export const createAIProfile = mutation({
  args: {
    name: v.string(),
    gender: v.union(v.literal("female"), v.literal("male")),
    avatarImageKey: v.optional(v.string()),
    age: v.optional(v.number()),
    zodiacSign: v.optional(v.string()),
    occupation: v.optional(v.string()),
    bio: v.optional(v.string()),
    interests: v.optional(v.array(v.string())),
    personalityTraits: v.optional(v.array(v.string())),
    profileImageKeys: v.optional(v.array(v.string())),
    language: v.optional(v.string()),
    location: v.optional(v.string()),
    voiceId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    // Get user profile to check/deduct credits
    const profile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();

    if (!profile) {
      throw new Error("User profile not found");
    }

    const currentCredits = profile.credits ?? 0;
    const creationCost = 10;

    if (currentCredits < creationCost) {
      throw new Error("Insufficient credits");
    }

    // Deduct credits
    await ctx.db.patch(profile._id, {
      credits: currentCredits - creationCost,
    });

    // Create the AI profile
    const aiProfileId = await ctx.db.insert("aiProfiles", {
      name: args.name,
      gender: args.gender,
      avatarImageKey: args.avatarImageKey,
      isUserCreated: true,
      visibleOn: ["web", "ios", "android"],
      status: "active",
      age: args.age,
      zodiacSign: args.zodiacSign,
      occupation: args.occupation,
      bio: args.bio,
      interests: args.interests,
      personalityTraits: args.personalityTraits,
      profileImageKeys: args.profileImageKeys,
      language: args.language ?? "en",
      location: args.location,
      voiceId: args.voiceId,
      createdByUserId: user._id,
    });

    return aiProfileId;
  },
});

/**
 * Update an existing AI profile (user-created only).
 */
export const updateAIProfile = mutation({
  args: {
    profileId: v.id("aiProfiles"),
    name: v.optional(v.string()),
    avatarImageKey: v.optional(v.string()),
    age: v.optional(v.number()),
    zodiacSign: v.optional(v.string()),
    occupation: v.optional(v.string()),
    bio: v.optional(v.string()),
    interests: v.optional(v.array(v.string())),
    personalityTraits: v.optional(v.array(v.string())),
    profileImageKeys: v.optional(v.array(v.string())),
    language: v.optional(v.string()),
    location: v.optional(v.string()),
    voiceId: v.optional(v.string()),
  },
  handler: async (ctx, { profileId, ...updates }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    // Only allow updating user-created profiles
    if (!profile.isUserCreated || profile.createdByUserId !== user._id) {
      throw new Error("Cannot edit this profile");
    }

    // Filter out undefined values
    const patch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        patch[key] = value;
      }
    }

    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(profileId, patch);
    }

    return profileId;
  },
});

/**
 * Archive an AI profile (user-created only).
 */
export const archiveAIProfile = mutation({
  args: {
    profileId: v.id("aiProfiles"),
  },
  handler: async (ctx, { profileId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    // Only allow archiving user-created profiles
    if (!profile.isUserCreated || profile.createdByUserId !== user._id) {
      throw new Error("Cannot archive this profile");
    }

    await ctx.db.patch(profileId, { status: "archived" });

    return null;
  },
});

/**
 * Admin: Update any system AI profile (not user-created).
 * Only users with isAdmin=true can use this.
 */
export const adminUpdateProfile = mutation({
  args: {
    profileId: v.id("aiProfiles"),
    name: v.optional(v.string()),
    username: v.optional(v.string()),
    gender: v.optional(v.union(v.literal("female"), v.literal("male"))),
    avatarImageKey: v.optional(v.string()),
    age: v.optional(v.number()),
    zodiacSign: v.optional(v.string()),
    occupation: v.optional(v.string()),
    bio: v.optional(v.string()),
    interests: v.optional(v.array(v.string())),
    personalityTraits: v.optional(v.array(v.string())),
    profileImageKeys: v.optional(v.array(v.string())),
    language: v.optional(v.string()),
    location: v.optional(v.string()),
    voiceId: v.optional(v.string()),
    status: v.optional(
      v.union(v.literal("active"), v.literal("pending"), v.literal("archived")),
    ),
    visibleOn: v.optional(
      v.array(
        v.union(v.literal("web"), v.literal("ios"), v.literal("android")),
      ),
    ),
    isTrending: v.optional(v.boolean()),
    communicationStyle: v.optional(
      v.object({
        tone: v.optional(v.string()),
        responseLength: v.optional(v.string()),
        usesEmojis: v.optional(v.boolean()),
        usesSlang: v.optional(v.boolean()),
        flirtLevel: v.optional(v.number()),
      }),
    ),
  },
  handler: async (ctx, { profileId, ...updates }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    // Check if user is admin
    const userProfile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();

    if (!userProfile?.isAdmin) {
      throw new Error("Admin access required");
    }

    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    // Only allow updating system profiles (not user-created)
    if (profile.isUserCreated) {
      throw new Error("Cannot admin-edit user-created profiles");
    }

    if (
      updates.avatarImageKey !== undefined &&
      updates.avatarImageKey !== profile.avatarImageKey &&
      !(profile.profileImageKeys ?? []).includes(updates.avatarImageKey)
    ) {
      throw new ConvexError("Avatar image must belong to this profile");
    }

    let normalizedUsername: string | undefined;
    if (updates.username !== undefined) {
      normalizedUsername = normalizePublicProfileUsername(updates.username);

      if (!normalizedUsername) {
        throw new ConvexError("Username is required");
      }

      if (isReservedPublicProfileUsername(normalizedUsername)) {
        throw new ConvexError("Username is reserved");
      }

      const matchingProfiles = await ctx.db
        .query("aiProfiles")
        .withIndex("by_username", (q) => q.eq("username", normalizedUsername))
        .collect();

      if (matchingProfiles.some((item) => item._id !== profileId)) {
        throw new ConvexError("Username already exists");
      }
    }

    // Filter out undefined values
    const patch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        patch[key] = key === "username" ? normalizedUsername : value;
      }
    }

    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(profileId, patch);
    }

    return profileId;
  },
});

export const adminDeleteProfile = mutation({
  args: {
    profileId: v.id("aiProfiles"),
  },
  returns: v.null(),
  handler: async (ctx, { profileId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const userProfile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();

    if (!userProfile?.isAdmin) {
      throw new Error("Admin access required");
    }

    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    if (profile.isUserCreated) {
      throw new Error("Cannot admin-delete user-created profiles");
    }

    const imageKeys = [
      profile.avatarImageKey,
      ...(profile.profileImageKeys ?? []),
    ].filter((key): key is string => Boolean(key));

    for (const imageKey of new Set(imageKeys)) {
      try {
        await r2.deleteObject(ctx, imageKey);
      } catch (error) {
        console.error("[adminDeleteProfile] Failed to delete R2 object:", {
          profileId,
          imageKey,
          error,
        });
      }
    }

    const pendingAdminUploads = await ctx.db
      .query("pendingAdminUploads")
      .collect();
    for (const ticket of pendingAdminUploads) {
      if (ticket.profileId === profileId) {
        await ctx.db.delete(ticket._id);
      }
    }

    const profileInteractions = await ctx.db
      .query("profileInteractions")
      .collect();
    for (const interaction of profileInteractions) {
      if (interaction.aiProfileId === profileId) {
        await ctx.db.delete(interaction._id);
      }
    }

    const conversations = await ctx.db.query("aiConversations").collect();

    for (const conversation of conversations) {
      if (conversation.aiProfileId !== profileId) {
        continue;
      }

      let deleteResult = await ctx.runMutation(
        components.agent.threads.deleteAllForThreadIdAsync,
        { threadId: conversation.threadId },
      );

      while (!deleteResult.isDone) {
        deleteResult = await ctx.runMutation(
          components.agent.threads.deleteAllForThreadIdAsync,
          { threadId: conversation.threadId },
        );
      }

      const chatImages = await ctx.db
        .query("chatImages")
        .withIndex("by_conversation", (q) =>
          q.eq("conversationId", conversation._id),
        )
        .collect();

      for (const image of chatImages) {
        if (image.imageKey) {
          try {
            await r2.deleteObject(ctx, image.imageKey);
          } catch (error) {
            console.error(
              "[adminDeleteProfile] Failed to delete chat image from R2:",
              {
                profileId,
                conversationId: conversation._id,
                imageKey: image.imageKey,
                error,
              },
            );
          }
        }

        await ctx.db.delete(image._id);
      }

      const chatVideos = await ctx.db
        .query("chatVideos")
        .withIndex("by_conversation", (q) =>
          q.eq("conversationId", conversation._id),
        )
        .collect();

      for (const video of chatVideos) {
        if (video.videoKey) {
          try {
            await r2.deleteObject(ctx, video.videoKey);
          } catch (error) {
            console.error(
              "[adminDeleteProfile] Failed to delete chat video from R2:",
              {
                profileId,
                conversationId: conversation._id,
                videoKey: video.videoKey,
                error,
              },
            );
          }
        }

        if (video.posterKey) {
          try {
            await r2.deleteObject(ctx, video.posterKey);
          } catch (error) {
            console.error(
              "[adminDeleteProfile] Failed to delete chat video poster from R2:",
              {
                profileId,
                conversationId: conversation._id,
                posterKey: video.posterKey,
                error,
              },
            );
          }
        }

        await ctx.db.delete(video._id);
      }

      const quizSessions = await ctx.db
        .query("quizSessions")
        .withIndex("by_conversation", (q) =>
          q.eq("conversationId", conversation._id),
        )
        .collect();

      for (const quizSession of quizSessions) {
        await ctx.db.delete(quizSession._id);
      }

      await ctx.db.delete(conversation._id);
    }

    await ctx.db.delete(profileId);
    return null;
  },
});

/**
 * Admin: Generate upload URL for AI profile images.
 *
 * Records a short-lived `pendingAdminUploads` ticket so `onSyncMetadata`
 * will accept + auto-patch the resulting R2 object. The ticket is consumed
 * on successful upload or GC'd after TTL.
 */
export const adminGenerateUploadUrl = mutation({
  args: {
    profileId: v.id("aiProfiles"),
    type: v.union(v.literal("avatar"), v.literal("gallery")),
  },
  handler: async (ctx, { profileId, type }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    // Check if user is admin
    const userProfile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();

    if (!userProfile?.isAdmin) {
      throw new Error("Admin access required");
    }

    // Rate-limit admin upload URL minting.
    await rateLimiter.limit(ctx, "adminUploadUrlMint", {
      key: user._id,
      throws: true,
    });

    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    if (profile.isUserCreated) {
      throw new Error("Cannot admin-edit user-created profiles");
    }

    // Create a key with aiProfiles prefix and type info
    const key = `aiProfiles/${profileId}/${type}/${crypto.randomUUID()}`;

    // Record a pending-upload ticket (10 min TTL). onSyncMetadata looks this
    // up to confirm the upload was admin-initiated before patching the profile.
    await ctx.db.insert("pendingAdminUploads", {
      key,
      profileId,
      type,
      adminUserId: user._id,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    const { url } = await r2.generateUploadUrl(key);
    return { url, key };
  },
});

/**
 * Admin: Delete an image from AI profile.
 */
export const adminDeleteProfileImage = mutation({
  args: {
    profileId: v.id("aiProfiles"),
    imageKey: v.string(),
    type: v.union(v.literal("avatar"), v.literal("gallery")),
  },
  handler: async (ctx, { profileId, imageKey, type }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    // Check if user is admin
    const userProfile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();

    if (!userProfile?.isAdmin) {
      throw new Error("Admin access required");
    }

    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    if (profile.isUserCreated) {
      throw new Error("Cannot admin-edit user-created profiles");
    }

    // Delete from R2
    await r2.deleteObject(ctx, imageKey);

    // Update the profile
    if (type === "avatar") {
      await ctx.db.patch(profileId, { avatarImageKey: undefined });
    } else {
      const currentKeys = profile.profileImageKeys ?? [];
      const newKeys = currentKeys.filter((k) => k !== imageKey);
      await ctx.db.patch(profileId, { profileImageKeys: newKeys });
    }

    return null;
  },
});

/**
 * Internal mutation to create a chat image request from agent tool call.
 * This is called when the agent decides to send an image based on conversation.
 * No authentication check needed as it's called from internal action.
 */
export const createChatImageRequestInternal = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
    userId: v.string(), // Better Auth user ID (string, not v.id("users"))
    aiProfileId: v.id("aiProfiles"),
    platform: v.optional(
      v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
    ),
    prompt: v.string(),
    styleOptions: chatImageStyleOptionsValidator,
    promptMessageId: v.optional(v.string()),
  },
  returns: v.union(v.id("chatImages"), v.null()),
  handler: async (
    ctx,
    {
      conversationId,
      userId,
      aiProfileId,
      platform,
      prompt,
      styleOptions,
      promptMessageId,
    },
  ) => {
    // Get user profile to check/deduct credits
    const profile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", userId))
      .unique();

    if (!profile) {
      console.error("User profile not found for agent image request");
      return null;
    }

    const currentCredits = profile.credits ?? 0;
    const imageCost = CHAT_IMAGE_REQUEST_CREDIT_COST;

    if (currentCredits < imageCost) {
      console.log("Insufficient credits for agent image request");
      const conversation = await ctx.db.get(conversationId);
      const aiProfile = await ctx.db.get(aiProfileId);

      if (conversation?.threadId && aiProfile) {
        await saveMediaCreditsRequiredMessage(ctx, {
          threadId: conversation.threadId,
          userId,
          agentName: aiProfile.name,
          action: "image_request",
          requiredCredits: imageCost,
          currentCredits,
        });
      }

      return null;
    }

    // Deduct credits
    await ctx.db.patch(profile._id, {
      credits: currentCredits - imageCost,
    });

    // Create chat image request
    const requestId = await ctx.db.insert("chatImages", {
      conversationId,
      userId,
      aiProfileId,
      platform,
      prompt,
      styleOptions,
      status: "pending",
      creditsCharged: imageCost,
    });

    await attachMediaProcessingPlaceholder(ctx, {
      conversationId,
      requestId,
      mediaType: "image",
      prompt,
      promptMessageId,
    });

    // Schedule image generation
    await ctx.scheduler.runAfter(
      0,
      internal.features.ai.actions.generateChatImage,
      {
        requestId,
      },
    );

    console.log("Created agent-initiated image request:", requestId);
    return requestId;
  },
});

/**
 * Request a custom image from an AI profile (selfies, photos, etc.).
 */
export const requestChatImage = mutation({
  args: {
    conversationId: v.id("aiConversations"),
    prompt: v.string(),
    platform: v.optional(
      v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
    ),
    styleOptions: chatImageStyleOptionsValidator,
  },
  returns: v.id("chatImages"),
  handler: async (ctx, { conversationId, prompt, platform, styleOptions }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      throw new Error("Conversation not found");
    }

    // Get user profile to check/deduct credits
    const profile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();

    if (!profile) {
      throw new Error("User profile not found");
    }

    const currentCredits = profile.credits ?? 0;
    const imageCost = 5;

    if (currentCredits < imageCost) {
      throw new Error("Insufficient credits");
    }

    // Deduct credits
    await ctx.db.patch(profile._id, {
      credits: currentCredits - imageCost,
    });

    // Create chat image request
    const requestId = await ctx.db.insert("chatImages", {
      conversationId,
      userId: user._id,
      aiProfileId: conversation.aiProfileId,
      platform,
      prompt,
      styleOptions,
      status: "pending",
      creditsCharged: imageCost,
    });

    // Add user message showing the image request
    if (conversation.threadId) {
      const styleDescription = styleOptions
        ? [
            "Send me a selfie",
            styleOptions.hairstyle && `with ${styleOptions.hairstyle}`,
            styleOptions.clothing && `wearing ${styleOptions.clothing}`,
            styleOptions.scene && `in a ${styleOptions.scene} setting`,
          ]
            .filter(Boolean)
            .join(", ")
        : "";
      const detailDescription = styleOptions?.description?.trim();

      const userMessage = [
        detailDescription ? `${detailDescription}` : null,
        `${styleDescription ? ` ${styleDescription}` : ""}`,
      ]
        .filter(Boolean)
        .join(" ");

      // Save user message with prompt parameter (for user messages)
      await saveMessage(ctx, components.agent, {
        threadId: conversation.threadId,
        userId: user._id,
        prompt: JSON.stringify({
          type: "image_request",
          prompt,
          styleOptions,
          requestId,
          message: userMessage,
        }),
      });

      await attachMediaProcessingPlaceholder(ctx, {
        conversationId,
        requestId,
        mediaType: "image",
        prompt,
      });
    }

    // Schedule image generation
    await ctx.scheduler.runAfter(
      0,
      internal.features.ai.actions.generateChatImage,
      {
        requestId,
      },
    );

    return requestId;
  },
});

/**
 * Internal mutation to update chat image request status.
 */
export const updateChatImageRequest = internalMutation({
  args: {
    requestId: v.id("chatImages"),
    status: v.union(
      v.literal("pending"),
      v.literal("processing"),
      v.literal("completed"),
      v.literal("failed"),
    ),
    imageKey: v.optional(v.string()),
    replicateJobId: v.optional(v.string()),
    errorMessage: v.optional(v.string()),
  },
  handler: async (ctx, { requestId, ...updates }) => {
    const request = await ctx.db.get(requestId);
    if (!request) {
      throw new Error("Chat image request not found");
    }

    if (request.status === "completed" || request.status === "failed") {
      return null;
    }

    const patch: Record<string, unknown> = { status: updates.status };
    if (updates.imageKey) patch.imageKey = updates.imageKey;
    if (updates.replicateJobId) patch.replicateJobId = updates.replicateJobId;
    if (updates.errorMessage) patch.errorMessage = updates.errorMessage;

    await ctx.db.patch(requestId, patch);

    if (updates.status === "completed" && updates.imageKey) {
      const conversation = await ctx.db.get(request.conversationId);
      if (conversation && conversation.threadId) {
        const profile = await ctx.db.get(request.aiProfileId);

        if (profile) {
          const responseContent = buildMediaResponseContent("image", {
            requestId,
            prompt: request.prompt,
            imageKey: updates.imageKey,
          });

          if (request.responseMessageId) {
            await patchAgentMessageContent(
              ctx,
              request.responseMessageId,
              responseContent,
            );
          } else {
            await saveMessage(ctx, components.agent, {
              threadId: conversation.threadId,
              userId: conversation.userId,
              message: {
                role: "assistant",
                content: responseContent,
              },
              agentName: profile.name,
            });
          }
        }
      }
    }

    if (updates.status === "failed") {
      const userProfile = await ctx.db
        .query("profile")
        .withIndex("by_auth_user_id", (q) => q.eq("authUserId", request.userId))
        .unique();

      if (userProfile) {
        await ctx.db.patch(userProfile._id, {
          credits: (userProfile.credits ?? 0) + request.creditsCharged,
        });
      }

      const conversation = await ctx.db.get(request.conversationId);
      if (conversation && conversation.threadId) {
        const profile = await ctx.db.get(request.aiProfileId);
        if (profile) {
          const failureMessage =
            "Oops, I couldn't take that photo right now. My camera seems to be acting up! Can you ask me something else instead?";
          const failureContent = buildMediaFailedContent(
            "image",
            requestId,
            failureMessage,
          );

          if (request.responseMessageId) {
            await patchAgentMessageContent(
              ctx,
              request.responseMessageId,
              failureContent,
            );
          } else {
            await saveMessage(ctx, components.agent, {
              threadId: conversation.threadId,
              userId: conversation.userId,
              message: {
                role: "assistant",
                content: failureContent,
              },
              agentName: profile.name,
            });
          }
        }
      }
    }

    return null;
  },
});

/**
 * Internal mutation to create a chat video request from agent tool call.
 */
export const createChatVideoRequestInternal = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    aiProfileId: v.id("aiProfiles"),
    platform: v.optional(
      v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
    ),
    prompt: v.string(),
    styleOptions: chatVideoStyleOptionsValidator,
    promptMessageId: v.optional(v.string()),
  },
  returns: v.union(v.id("chatVideos"), v.null()),
  handler: async (
    ctx,
    {
      conversationId,
      userId,
      aiProfileId,
      platform,
      prompt,
      styleOptions,
      promptMessageId,
    },
  ) => {
    const profile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", userId))
      .unique();

    if (!profile) {
      console.error("User profile not found for agent video request");
      return null;
    }

    const currentCredits = profile.credits ?? 0;
    const videoDuration = await getChatVideoDurationForUser(ctx, userId);
    const videoCost = CHAT_VIDEO_CREDIT_COSTS[videoDuration];

    if (currentCredits < videoCost) {
      console.log("Insufficient credits for agent video request");
      const conversation = await ctx.db.get(conversationId);
      const aiProfile = await ctx.db.get(aiProfileId);

      if (conversation?.threadId && aiProfile) {
        await saveMediaCreditsRequiredMessage(ctx, {
          threadId: conversation.threadId,
          userId,
          agentName: aiProfile.name,
          action: "video_request",
          requiredCredits: videoCost,
          currentCredits,
        });
      }

      return null;
    }

    await ctx.db.patch(profile._id, {
      credits: currentCredits - videoCost,
    });

    const requestId = await ctx.db.insert("chatVideos", {
      conversationId,
      userId,
      aiProfileId,
      platform,
      prompt,
      styleOptions: { ...(styleOptions ?? {}), duration: videoDuration },
      status: "pending",
      creditsCharged: videoCost,
    });

    await attachMediaProcessingPlaceholder(ctx, {
      conversationId,
      requestId,
      mediaType: "video",
      prompt,
      promptMessageId,
    });

    await ctx.scheduler.runAfter(
      0,
      internal.features.ai.actions.generateChatVideo,
      {
        requestId,
      },
    );

    console.log("Created agent-initiated video request:", requestId);
    return requestId;
  },
});

/**
 * Request a custom video from an AI profile.
 */
export const requestChatVideo = mutation({
  args: {
    conversationId: v.id("aiConversations"),
    prompt: v.string(),
    platform: v.optional(
      v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
    ),
    styleOptions: chatVideoStyleOptionsValidator,
  },
  returns: v.id("chatVideos"),
  handler: async (ctx, { conversationId, prompt, platform, styleOptions }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      throw new Error("Conversation not found");
    }

    const profile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();

    if (!profile) {
      throw new Error("User profile not found");
    }

    const currentCredits = profile.credits ?? 0;
    const videoDuration =
      normalizeChatVideoDuration(styleOptions?.duration) ??
      (await getChatVideoDurationForUser(ctx, user._id));
    const videoCost = CHAT_VIDEO_CREDIT_COSTS[videoDuration];

    if (currentCredits < videoCost) {
      throw new Error("Insufficient credits");
    }

    await ctx.db.patch(profile._id, {
      credits: currentCredits - videoCost,
    });

    const resolvedStyleOptions = {
      ...(styleOptions ?? {}),
      duration: videoDuration,
    };

    const requestId = await ctx.db.insert("chatVideos", {
      conversationId,
      userId: user._id,
      aiProfileId: conversation.aiProfileId,
      platform,
      prompt,
      styleOptions: resolvedStyleOptions,
      status: "pending",
      creditsCharged: videoCost,
    });

    if (conversation.threadId) {
      const styleDescription = styleOptions
        ? [
            "Send me a video",
            styleOptions.hairstyle && `with ${styleOptions.hairstyle}`,
            styleOptions.clothing && `wearing ${styleOptions.clothing}`,
            styleOptions.scene && `in a ${styleOptions.scene} setting`,
          ]
            .filter(Boolean)
            .join(", ")
        : "";
      const detailDescription = styleOptions?.description?.trim();

      const userMessage = [
        detailDescription ? `${detailDescription}` : null,
        `${styleDescription ? ` ${styleDescription}` : ""}`,
      ]
        .filter(Boolean)
        .join(" ");

      await saveMessage(ctx, components.agent, {
        threadId: conversation.threadId,
        userId: user._id,
        prompt: JSON.stringify({
          type: "video_request",
          prompt,
          styleOptions: resolvedStyleOptions,
          requestId,
          message: userMessage,
        }),
      });

      await attachMediaProcessingPlaceholder(ctx, {
        conversationId,
        requestId,
        mediaType: "video",
        prompt,
      });
    }

    await ctx.scheduler.runAfter(
      0,
      internal.features.ai.actions.generateChatVideo,
      {
        requestId,
      },
    );

    return requestId;
  },
});

/**
 * Internal mutation to update chat video request status.
 */
export const updateChatVideoRequest = internalMutation({
  args: {
    requestId: v.id("chatVideos"),
    status: v.union(
      v.literal("pending"),
      v.literal("processing"),
      v.literal("completed"),
      v.literal("failed"),
    ),
    videoKey: v.optional(v.string()),
    posterKey: v.optional(v.string()),
    replicateJobId: v.optional(v.string()),
    errorMessage: v.optional(v.string()),
  },
  handler: async (ctx, { requestId, ...updates }) => {
    const request = await ctx.db.get(requestId);
    if (!request) {
      throw new Error("Chat video request not found");
    }

    if (request.status === "completed" || request.status === "failed") {
      return null;
    }

    const patch: Record<string, unknown> = { status: updates.status };
    if (updates.videoKey) patch.videoKey = updates.videoKey;
    if (updates.posterKey) patch.posterKey = updates.posterKey;
    if (updates.replicateJobId) patch.replicateJobId = updates.replicateJobId;
    if (updates.errorMessage) patch.errorMessage = updates.errorMessage;

    await ctx.db.patch(requestId, patch);

    if (updates.status === "completed" && updates.videoKey) {
      const conversation = await ctx.db.get(request.conversationId);
      if (conversation && conversation.threadId) {
        const profile = await ctx.db.get(request.aiProfileId);

        if (profile) {
          const responseContent = buildMediaResponseContent("video", {
            requestId,
            prompt: request.prompt,
            videoKey: updates.videoKey,
            posterKey: updates.posterKey ?? request.posterKey,
          });

          if (request.responseMessageId) {
            await patchAgentMessageContent(
              ctx,
              request.responseMessageId,
              responseContent,
            );
          } else {
            await saveMessage(ctx, components.agent, {
              threadId: conversation.threadId,
              userId: conversation.userId,
              message: {
                role: "assistant",
                content: responseContent,
              },
              agentName: profile.name,
            });
          }
        }
      }
    }

    if (updates.status === "failed") {
      const userProfile = await ctx.db
        .query("profile")
        .withIndex("by_auth_user_id", (q) => q.eq("authUserId", request.userId))
        .unique();

      if (userProfile) {
        await ctx.db.patch(userProfile._id, {
          credits: (userProfile.credits ?? 0) + request.creditsCharged,
        });
      }

      const conversation = await ctx.db.get(request.conversationId);
      if (conversation && conversation.threadId) {
        const profile = await ctx.db.get(request.aiProfileId);
        if (profile) {
          const failureMessage =
            "Sorry, I couldn't record that video right now. My camera seems to be acting up! Can you ask me something else instead?";
          const failureContent = buildMediaFailedContent(
            "video",
            requestId,
            failureMessage,
          );

          if (request.responseMessageId) {
            await patchAgentMessageContent(
              ctx,
              request.responseMessageId,
              failureContent,
            );
          } else {
            await saveMessage(ctx, components.agent, {
              threadId: conversation.threadId,
              userId: conversation.userId,
              message: {
                role: "assistant",
                content: failureContent,
              },
              agentName: profile.name,
            });
          }
        }
      }
    }

    return null;
  },
});

/**
 * Delete a user message and its AI response.
 * The user can only delete their own messages.
 * This deletes the user message and the following AI response(s).
 *
 * messageId is optional for backward compatibility with older clients that
 * only sent conversationId + messageOrder.
 */
export const deleteMessage = mutation({
  args: {
    conversationId: v.id("aiConversations"),
    messageId: v.optional(v.string()),
    messageOrder: v.number(),
  },
  returns: v.object({ success: v.boolean() }),
  handler: async (ctx, { conversationId, messageId, messageOrder }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      throw new Error("Conversation not found");
    }

    let promptContent = "";
    if (messageId) {
      const [promptMessage] = await ctx.runQuery(
        components.agent.messages.getMessagesByIds,
        { messageIds: [messageId] },
      );
      if (
        !promptMessage ||
        promptMessage.threadId !== conversation.threadId ||
        promptMessage.userId !== user._id ||
        promptMessage.message?.role !== "user" ||
        promptMessage.order !== messageOrder
      ) {
        throw new Error("Message not found");
      }
      promptContent =
        typeof promptMessage.message?.content === "string"
          ? promptMessage.message.content
          : "";

      if (conversation.pendingPromptMessageId === messageId) {
        await ctx.db.patch(conversationId, {
          pendingPromptMessageId: null,
          cancelledPromptMessageIds: Array.from(
            new Set([
              ...(conversation.cancelledPromptMessageIds ?? []),
              messageId,
            ]),
          ),
        });
      }
    }

    // Get the AI profile to create the agent
    const profile = await ctx.db.get(conversation.aiProfileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    // Create the agent for this profile to use deleteMessageRange
    const agent = createAIProfileAgent(profile);

    const [chatImages, chatVideos] = await Promise.all([
      ctx.db
        .query("chatImages")
        .withIndex("by_conversation", (q) =>
          q.eq("conversationId", conversationId),
        )
        .collect(),
      ctx.db
        .query("chatVideos")
        .withIndex("by_conversation", (q) =>
          q.eq("conversationId", conversationId),
        )
        .collect(),
    ]);
    const mediaResponseMessageIds = [
      ...chatImages.map((image) => image.responseMessageId),
      ...chatVideos.map((video) => video.responseMessageId),
    ].filter((responseMessageId): responseMessageId is string =>
      Boolean(responseMessageId),
    );
    const mediaResponseMessages =
      mediaResponseMessageIds.length > 0
        ? await ctx.runQuery(components.agent.messages.getMessagesByIds, {
            messageIds: mediaResponseMessageIds,
          })
        : [];
    const mediaResponseMessagesById = new Map(
      mediaResponseMessages
        .filter((message) => message?.threadId === conversation.threadId)
        .map((message) => [message?._id, message] as const)
        .filter(
          (
            entry,
          ): entry is readonly [
            string,
            NonNullable<(typeof mediaResponseMessages)[number]>,
          ] => Boolean(entry[0] && entry[1]),
        ),
    );
    const directMediaRequestId = promptContent.match(
      /"type"\s*:\s*"(?:image|video)_request"[\s\S]*?"requestId"\s*:\s*"([^"]+)"/,
    )?.[1];
    const imagesToDelete = chatImages.filter(
      (image) =>
        image._id === directMediaRequestId ||
        (image.responseMessageId &&
          mediaResponseMessagesById.get(image.responseMessageId)?.order ===
            messageOrder),
    );
    const videosToDelete = chatVideos.filter(
      (video) =>
        video._id === directMediaRequestId ||
        (video.responseMessageId &&
          mediaResponseMessagesById.get(video.responseMessageId)?.order ===
            messageOrder),
    );
    const outOfOrderMediaResponseIds = new Set(
      [...imagesToDelete, ...videosToDelete]
        .map((media) => media.responseMessageId)
        .filter((responseMessageId): responseMessageId is string => {
          if (!responseMessageId) {
            return false;
          }
          return (
            mediaResponseMessagesById.get(responseMessageId)?.order !==
            messageOrder
          );
        }),
    );

    for (const image of imagesToDelete) {
      if (image.imageKey) {
        await r2.deleteObject(ctx, image.imageKey);
      }
      await ctx.db.delete(image._id);
    }

    for (const video of videosToDelete) {
      if (video.videoKey) {
        await r2.deleteObject(ctx, video.videoKey);
      }
      if (video.posterKey) {
        await r2.deleteObject(ctx, video.posterKey);
      }
      await ctx.db.delete(video._id);
    }

    for (const responseMessageId of outOfOrderMediaResponseIds) {
      await agent.deleteMessage(ctx, { messageId: responseMessageId });
    }

    // One Agent order contains the user prompt and all of its responses.
    await agent.deleteMessageRange(ctx, {
      threadId: conversation.threadId,
      startOrder: messageOrder,
      endOrder: messageOrder + 1,
    });

    // Update conversation message count
    const newMessageCount = Math.max(0, conversation.messageCount - 1);
    await ctx.db.patch(conversationId, {
      messageCount: newMessageCount,
      relationshipLevel: calculateRelationshipLevel(newMessageCount),
    });

    return { success: true };
  },
});

/**
 * Clear all messages and images from a conversation.
 * This resets the conversation to its initial state.
 */
export const clearChat = mutation({
  args: {
    conversationId: v.id("aiConversations"),
  },
  returns: v.object({ success: v.boolean(), newThreadId: v.string() }),
  handler: async (ctx, { conversationId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      throw new Error("Conversation not found");
    }

    // Get the AI profile
    const profile = await ctx.db.get(conversation.aiProfileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    const oldThreadId = conversation.threadId;

    // Delete the old thread completely (messages, streams, embeddings, etc.)
    // This is async and will continue in the background, but starts immediately
    let deleteResult = await ctx.runMutation(
      components.agent.threads.deleteAllForThreadIdAsync,
      { threadId: oldThreadId },
    );

    // Keep calling until deletion is complete
    while (!deleteResult.isDone) {
      deleteResult = await ctx.runMutation(
        components.agent.threads.deleteAllForThreadIdAsync,
        { threadId: oldThreadId },
      );
    }

    // Create a new thread for fresh conversation
    const newThreadId = await createThread(ctx, components.agent, {
      userId: user._id,
      title: `Chat with ${profile.name}`,
      summary: `Conversation with AI profile ${profile.name}`,
    });

    // Delete all chat images for this conversation
    console.log(
      "[clearChat] Querying chatImages for conversationId:",
      conversationId,
    );
    const chatImages = await ctx.db
      .query("chatImages")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", conversationId),
      )
      .collect();

    console.log(
      "[clearChat] Found chatImages:",
      chatImages.length,
      chatImages.map((img) => ({ id: img._id, imageKey: img.imageKey })),
    );

    for (const image of chatImages) {
      console.log(
        "[clearChat] Processing image:",
        image._id,
        "imageKey:",
        image.imageKey,
      );
      // Delete from R2 if there's an imageKey
      if (image.imageKey) {
        try {
          console.log("[clearChat] Deleting R2 object:", image.imageKey);
          await r2.deleteObject(ctx, image.imageKey);
          console.log("[clearChat] R2 delete success for:", image.imageKey);
        } catch (error) {
          console.error(
            "[clearChat] Failed to delete R2 object:",
            image.imageKey,
            error,
          );
        }
      }
      console.log("[clearChat] Deleting DB record:", image._id);
      await ctx.db.delete(image._id);
      console.log("[clearChat] DB delete success for:", image._id);
    }

    const chatVideos = await ctx.db
      .query("chatVideos")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", conversationId),
      )
      .collect();

    for (const video of chatVideos) {
      if (video.videoKey) {
        try {
          await r2.deleteObject(ctx, video.videoKey);
        } catch (error) {
          console.error(
            "[clearChat] Failed to delete R2 object:",
            video.videoKey,
            error,
          );
        }
      }

      if (video.posterKey) {
        try {
          await r2.deleteObject(ctx, video.posterKey);
        } catch (error) {
          console.error(
            "[clearChat] Failed to delete R2 object:",
            video.posterKey,
            error,
          );
        }
      }

      await ctx.db.delete(video._id);
    }

    // Delete all quiz sessions for this conversation
    const quizSessions = await ctx.db
      .query("quizSessions")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", conversationId),
      )
      .collect();

    for (const session of quizSessions) {
      await ctx.db.delete(session._id);
    }

    // Update conversation with new thread and reset to initial state
    await ctx.db.patch(conversationId, {
      threadId: newThreadId,
      messageCount: 0,
      relationshipLevel: 1,
      compatibilityScore: 60,
      lastMessageAt: Date.now(),
      activeScenario: undefined,
      latestInnerThought: undefined,
    });

    return { success: true, newThreadId };
  },
});
