import { v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
} from "../../_generated/server";
import type { Doc } from "../../_generated/dataModel";
import { components, internal } from "../../_generated/api";
import { saveMessage } from "@convex-dev/agent";
import { PushNotifications } from "@convex-dev/expo-push-notifications";
import { authComponent } from "../../lib/betterAuth";
import { resolveChatLanguage } from "../../lib/languages";
import { CREDITS_PRICING } from "../credits/pricing";
import { incrementDailyMissionMetric } from "../credits/missions";
import { getUtcDateKey } from "../credits/queries";
import { calculateRelationshipLevel } from "./agent";
import { getRelationshipProgress, getRelationshipStage } from "./relationship";
import {
  listActiveStoryScenarios,
  listActiveVirtualGifts,
  resolveStoryScenarioBySlug,
  resolveVirtualGiftBySlug,
} from "./catalog";
import { getEffectiveGiftPrice } from "./gifts";
import {
  getMiniGameCatalogItem,
  MINI_GAME_CATALOG,
  type MiniGameType,
} from "./miniGames";

const pushNotifications = new PushNotifications<string>(
  components.pushNotifications,
  {
    logLevel: "DEBUG",
  },
);

const memoryCategoryValidator = v.union(
  v.literal("about_you"),
  v.literal("preferences"),
  v.literal("moments"),
  v.literal("inside_jokes"),
);

const PROACTIVE_MIN_IDLE_MS = 18 * 60 * 60 * 1000; // 18 hours
const PROACTIVE_MAX_IDLE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const PROACTIVE_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours

function formatRecentMessageText(message: {
  message?: { role?: string; content?: unknown };
  text?: string;
}): string | null {
  const raw =
    typeof message.text === "string" && message.text.trim().length > 0
      ? message.text.trim()
      : typeof message.message?.content === "string"
        ? message.message.content.trim()
        : "";

  if (!raw) {
    return null;
  }

  // Skip structured JSON payloads when summarizing conversation history
  if (raw.startsWith("{") && raw.endsWith("}")) {
    try {
      const parsed = JSON.parse(raw) as { type?: string; message?: string };
      if (parsed?.type) {
        return parsed.message?.trim() || null;
      }
    } catch {
      // Treat as normal text
    }
  }

  const role = message.message?.role === "user" ? "User" : "Companion";
  return `${role}: ${raw}`;
}

export const getConversationEngagement = query({
  args: {
    conversationId: v.id("aiConversations"),
  },
  handler: async (ctx, { conversationId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      return null;
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      return null;
    }

    const userProfile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();

    const isPremium = Boolean(userProfile?.isPremium);

    const [memories, diaryEntries, gifts, activeGifts, activeScenarios] =
      await Promise.all([
        ctx.db
          .query("conversationMemories")
          .withIndex("by_conversation", (q) =>
            q.eq("conversationId", conversationId),
          )
          .order("desc")
          .take(50),
        ctx.db
          .query("characterDiaryEntries")
          .withIndex("by_conversation", (q) =>
            q.eq("conversationId", conversationId),
          )
          .order("desc")
          .take(14),
        ctx.db
          .query("conversationGifts")
          .withIndex("by_conversation", (q) =>
            q.eq("conversationId", conversationId),
          )
          .order("desc")
          .take(25),
        listActiveVirtualGifts(ctx),
        listActiveStoryScenarios(ctx),
      ]);

    const todayDateKey = getUtcDateKey(0);
    const gamesUsedToday =
      userProfile?.dailyFreeGamesDate === todayDateKey
        ? (userProfile?.dailyFreeGamesUsed ?? 0)
        : 0;
    const freeGamesRemainingToday = isPremium
      ? 999
      : Math.max(0, 1 - gamesUsedToday);
    const freeVoiceNotesRemaining = isPremium
      ? 999
      : Math.max(0, 1 - (userProfile?.freeVoiceNotesUsed ?? 0));

    const relationshipProgress = getRelationshipProgress(
      conversation.messageCount,
      conversation.relationshipLevel,
    );

    return {
      isPremium,
      relationshipLevel: conversation.relationshipLevel,
      relationshipStage: relationshipProgress.stage,
      relationshipProgressPercent: relationshipProgress.progressPercent,
      messagesToNextLevel: relationshipProgress.messagesToNext,
      compatibilityScore: conversation.compatibilityScore,
      messageCount: conversation.messageCount,
      activeScenario: conversation.activeScenario ?? null,
      latestInnerThought: conversation.latestInnerThought ?? null,
      freeThoughtPeeksRemaining: conversation.freeThoughtPeeksRemaining ?? 0,
      innerThoughtCost: CREDITS_PRICING.INNER_THOUGHT_COST,
      freeGamesRemainingToday,
      freeVoiceNotesRemaining,
      voiceNoteCost: CREDITS_PRICING.VOICE_NOTE_COST,
      memories,
      diaryEntries: diaryEntries.map((entry) =>
        isPremium
          ? entry
          : {
              ...entry,
              entry: `${entry.entry.slice(0, 72).trim()}...`,
              isLockedPreview: true,
            },
      ),
      gifts,
      totalGiftsSent: gifts.length,
      giftCatalog: activeGifts.map((gift) => ({
        ...gift,
        effectiveCredits: getEffectiveGiftPrice(
          {
            id: gift.id,
            name: gift.name,
            credits: gift.credits,
            bondXp: gift.bondXp,
            tagline: gift.tagline,
            icon: "coffee",
            includesVoiceNote: gift.includesVoiceNote,
          },
          isPremium,
        ),
      })),
      miniGames: MINI_GAME_CATALOG,
      scenarios: activeScenarios,
      todayDateKey,
    };
  },
});

export const addMemory = mutation({
  args: {
    conversationId: v.id("aiConversations"),
    fact: v.string(),
    category: v.optional(memoryCategoryValidator),
  },
  returns: v.id("conversationMemories"),
  handler: async (ctx, { conversationId, fact, category }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      throw new Error("Conversation not found");
    }

    const trimmed = fact.trim().slice(0, 180);
    if (!trimmed) {
      throw new Error("Memory cannot be empty");
    }

    const userProfile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();
    const maxMemories = userProfile?.isPremium ? 50 : 10;

    const existing = await ctx.db
      .query("conversationMemories")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", conversationId),
      )
      .collect();

    if (existing.length >= maxMemories) {
      throw new Error(
        userProfile?.isPremium
          ? "Memory limit reached for this conversation"
          : "Free memory limit reached. Upgrade to Premium for up to 50 memories.",
      );
    }

    const normalized = trimmed.toLowerCase();
    const duplicate = existing.find(
      (item) => item.fact.trim().toLowerCase() === normalized,
    );
    if (duplicate) {
      return duplicate._id;
    }

    return await ctx.db.insert("conversationMemories", {
      conversationId,
      userId: user._id,
      aiProfileId: conversation.aiProfileId,
      fact: trimmed,
      category: category ?? "about_you",
      source: "user",
      createdAt: Date.now(),
    });
  },
});

export const deleteMemory = mutation({
  args: {
    memoryId: v.id("conversationMemories"),
  },
  returns: v.null(),
  handler: async (ctx, { memoryId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const memory = await ctx.db.get(memoryId);
    if (!memory || memory.userId !== user._id) {
      throw new Error("Memory not found");
    }

    await ctx.db.delete(memoryId);
    return null;
  },
});

export const startStoryScenario = mutation({
  args: {
    conversationId: v.id("aiConversations"),
    scenarioId: v.string(),
    platform: v.optional(
      v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
    ),
  },
  returns: v.object({
    scenarioId: v.string(),
    title: v.string(),
  }),
  handler: async (ctx, { conversationId, scenarioId, platform }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      throw new Error("Conversation not found");
    }

    const scenario = await resolveStoryScenarioBySlug(ctx, scenarioId);
    if (!scenario || !scenario.isActive) {
      throw new Error("Scenario not found");
    }

    const userProfile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();
    if (scenario.isPremium && !userProfile?.isPremium) {
      throw new Error("Premium required");
    }

    const aiProfile = await ctx.db.get(conversation.aiProfileId);
    if (!aiProfile) {
      throw new Error("Profile not found");
    }

    await ctx.db.patch(conversationId, {
      activeScenario: {
        id: scenario.id,
        title: scenario.title,
        setting: scenario.setting,
        startedAt: Date.now(),
      },
      lastMessageAt: Date.now(),
      lastMessagePreview: `Started scene: ${scenario.title}`,
      lastMessageRole: "assistant",
    });

    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId: user._id,
      message: {
        role: "assistant",
        content: JSON.stringify({
          type: "story_start",
          scenarioId: scenario.id,
          title: scenario.title,
          vibe: scenario.vibe,
          summary: scenario.summary,
        }),
      },
      agentName: aiProfile.name,
    });

    await incrementDailyMissionMetric(ctx, user._id, "engagementActions", 1);

    await ctx.scheduler.runAfter(
      0,
      internal.features.ai.engagementActions.generateStoryOpening,
      {
        conversationId,
        scenarioId: scenario.id,
        platform,
      },
    );

    return {
      scenarioId: scenario.id,
      title: scenario.title,
    };
  },
});

export const endStoryScenario = mutation({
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

    await ctx.db.patch(conversationId, {
      activeScenario: undefined,
    });
    return null;
  },
});

export const getEngagementContextInternal = internalQuery({
  args: {
    conversationId: v.id("aiConversations"),
    userId: v.optional(v.string()),
  },
  handler: async (ctx, { conversationId, userId }) => {
    const conversation = await ctx.db.get(conversationId);
    if (!conversation) {
      return null;
    }

    if (userId && conversation.userId !== userId) {
      return null;
    }

    const [profile, userProfile, preferences, memoryRows, messagesResult] =
      await Promise.all([
        ctx.db.get(conversation.aiProfileId),
        ctx.db
          .query("profile")
          .withIndex("by_auth_user_id", (q) =>
            q.eq("authUserId", conversation.userId),
          )
          .unique(),
        ctx.db
          .query("userPreferences")
          .withIndex("by_user", (q) => q.eq("userId", conversation.userId))
          .unique(),
        ctx.db
          .query("conversationMemories")
          .withIndex("by_conversation", (q) =>
            q.eq("conversationId", conversationId),
          )
          .order("desc")
          .take(15),
        ctx.runQuery(components.agent.messages.listMessagesByThreadId, {
          threadId: conversation.threadId,
          order: "desc",
          paginationOpts: { numItems: 10, cursor: null },
        }),
      ]);

    if (!profile) {
      return null;
    }

    const recentMessages = messagesResult.page
      .slice()
      .reverse()
      .map(formatRecentMessageText)
      .filter((line): line is string => line !== null);

    const todayKey = getUtcDateKey(0);
    const todayDiary = await ctx.db
      .query("characterDiaryEntries")
      .withIndex("by_conversation_date", (q) =>
        q.eq("conversationId", conversationId).eq("dateKey", todayKey),
      )
      .first();

    return {
      conversation,
      profile,
      userProfile,
      memories: memoryRows.map((row) => row.fact),
      recentMessages,
      chatLanguage: resolveChatLanguage(
        preferences?.chatLanguage,
        preferences?.appLanguage,
      ),
      stageName: getRelationshipStage(conversation.relationshipLevel).name,
      todayKey,
      todayDiary,
    };
  },
});

export const recordInnerThoughtInternal = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    mood: v.string(),
    thought: v.string(),
    chargeMode: v.union(
      v.literal("premium"),
      v.literal("free_peek"),
      v.literal("credits"),
    ),
  },
  returns: v.null(),
  handler: async (
    ctx,
    { conversationId, userId, mood, thought, chargeMode },
  ) => {
    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== userId) {
      throw new Error("Conversation not found");
    }

    const aiProfile = await ctx.db.get(conversation.aiProfileId);
    if (!aiProfile) {
      throw new Error("Profile not found");
    }

    const userProfile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", userId))
      .unique();

    if (chargeMode === "free_peek") {
      const remaining = conversation.freeThoughtPeeksRemaining ?? 0;
      if (remaining <= 0) {
        throw new Error("Insufficient credits");
      }
      await ctx.db.patch(conversationId, {
        freeThoughtPeeksRemaining: remaining - 1,
      });
    } else if (chargeMode === "credits") {
      if (!userProfile) {
        throw new Error("User profile not found");
      }
      const credits = userProfile.credits ?? 0;
      if (credits < CREDITS_PRICING.INNER_THOUGHT_COST) {
        throw new Error("Insufficient credits");
      }
      await ctx.db.patch(userProfile._id, {
        credits: credits - CREDITS_PRICING.INNER_THOUGHT_COST,
      });
    }

    await ctx.db.patch(conversationId, {
      latestInnerThought: {
        text: thought,
        mood,
        createdAt: Date.now(),
        afterMessageCount: conversation.messageCount,
      },
      lastMessageAt: Date.now(),
    });

    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId,
      message: {
        role: "assistant",
        content: JSON.stringify({
          type: "inner_thought",
          mood,
          thought,
        }),
      },
      agentName: aiProfile.name,
    });

    await incrementDailyMissionMetric(ctx, userId, "engagementActions", 1);

    return null;
  },
});

export const saveExtractedMemoriesInternal = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    aiProfileId: v.id("aiProfiles"),
    items: v.array(
      v.object({
        fact: v.string(),
        category: memoryCategoryValidator,
      }),
    ),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId, userId, aiProfileId, items }) => {
    const existing = await ctx.db
      .query("conversationMemories")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", conversationId),
      )
      .collect();

    const existingSet = new Set(
      existing.map((row) => row.fact.trim().toLowerCase()),
    );

    let inserted = 0;
    for (const item of items) {
      if (inserted >= 2) break;
      const trimmed = item.fact.trim().slice(0, 180);
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (existingSet.has(key)) continue;

      existingSet.add(key);
      await ctx.db.insert("conversationMemories", {
        conversationId,
        userId,
        aiProfileId,
        fact: trimmed,
        category: item.category,
        source: "auto",
        createdAt: Date.now(),
      });
      inserted += 1;
    }

    return null;
  },
});

export const saveDiaryEntryInternal = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    aiProfileId: v.id("aiProfiles"),
    title: v.string(),
    entry: v.string(),
    mood: v.string(),
    dateKey: v.string(),
  },
  returns: v.id("characterDiaryEntries"),
  handler: async (
    ctx,
    { conversationId, userId, aiProfileId, title, entry, mood, dateKey },
  ) => {
    const existing = await ctx.db
      .query("characterDiaryEntries")
      .withIndex("by_conversation_date", (q) =>
        q.eq("conversationId", conversationId).eq("dateKey", dateKey),
      )
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        title,
        entry,
        mood,
      });
      return existing._id;
    }

    return await ctx.db.insert("characterDiaryEntries", {
      conversationId,
      userId,
      aiProfileId,
      title,
      entry,
      mood,
      dateKey,
      createdAt: Date.now(),
    });
  },
});

export const saveAssistantTextMessageInternal = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
    text: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId, text }) => {
    const conversation = await ctx.db.get(conversationId);
    if (!conversation) return null;

    const aiProfile = await ctx.db.get(conversation.aiProfileId);
    if (!aiProfile) return null;

    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId: conversation.userId,
      message: {
        role: "assistant",
        content: text,
      },
      agentName: aiProfile.name,
    });

    await ctx.db.patch(conversationId, {
      lastMessageAt: Date.now(),
      lastMessagePreview: text,
      lastMessageRole: "assistant",
    });

    return null;
  },
});

export const getProactiveCandidatesInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const minLastMessageAt = now - PROACTIVE_MAX_IDLE_MS;
    const maxLastMessageAt = now - PROACTIVE_MIN_IDLE_MS;

    const conversations = await ctx.db
      .query("aiConversations")
      .order("desc")
      .take(150);

    const seenUsers = new Set<string>();
    const candidates: Array<{
      conversationId: (typeof conversations)[number]["_id"];
      userId: string;
    }> = [];

    for (const conv of conversations) {
      if (candidates.length >= 20) break;
      if (conv.proactiveEnabled === false) continue;
      if (conv.lastMessageRole === "proactive") continue;
      if (conv.messageCount < 2) continue;
      if (
        conv.lastMessageAt > maxLastMessageAt ||
        conv.lastMessageAt < minLastMessageAt
      ) {
        continue;
      }
      if (
        conv.lastProactiveAt &&
        now - conv.lastProactiveAt < PROACTIVE_COOLDOWN_MS
      ) {
        continue;
      }
      if (seenUsers.has(conv.userId)) continue;

      seenUsers.add(conv.userId);
      candidates.push({
        conversationId: conv._id,
        userId: conv.userId,
      });
    }

    return candidates;
  },
});

export const recordProactiveMessageInternal = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
    text: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId, text }) => {
    const conversation = await ctx.db.get(conversationId);
    if (!conversation) return null;

    const aiProfile = await ctx.db.get(conversation.aiProfileId);
    if (!aiProfile) return null;

    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId: conversation.userId,
      message: {
        role: "assistant",
        content: text,
      },
      agentName: aiProfile.name,
    });

    const now = Date.now();
    await ctx.db.patch(conversationId, {
      lastMessageAt: now,
      lastProactiveAt: now,
      lastMessagePreview: text,
      lastMessageRole: "proactive",
    });

    try {
      const pushStatus = await pushNotifications.getStatusForUser(ctx, {
        userId: conversation.userId,
      });

      if (pushStatus.hasToken && !pushStatus.paused) {
        await pushNotifications.sendPushNotification(ctx, {
          userId: conversation.userId,
          notification: {
            title: aiProfile.name,
            body: text,
            data: {
              conversationId,
            },
          },
        });
      }
    } catch (error) {
      console.warn("Proactive push notification skipped:", error);
    }

    return null;
  },
});

export async function applyBondXpAndLevelUp(
  ctx: MutationCtx,
  conversation: Doc<"aiConversations">,
  aiProfile: Doc<"aiProfiles">,
  userProfile: Doc<"profile"> | null,
  xpDelta: number,
  extraCompatibilityBoost = 0,
) {
  const newMessageCount = conversation.messageCount + Math.max(0, xpDelta);
  const previousLevel = conversation.relationshipLevel;
  const computedLevel = calculateRelationshipLevel(newMessageCount);
  const newLevel = Math.max(previousLevel, computedLevel);
  const didLevelUp = newLevel > previousLevel;

  const newCompatibility = Math.min(
    100,
    conversation.compatibilityScore + Math.max(0, extraCompatibilityBoost),
  );

  await ctx.db.patch(conversation._id, {
    messageCount: newMessageCount,
    relationshipLevel: newLevel,
    compatibilityScore: newCompatibility,
  });

  if (didLevelUp && userProfile) {
    const stage = getRelationshipStage(newLevel);
    await ctx.db.patch(userProfile._id, {
      credits:
        (userProfile.credits ?? 0) + CREDITS_PRICING.LEVEL_UP_BONUS_CREDITS,
    });

    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId: conversation.userId,
      message: {
        role: "assistant",
        content: JSON.stringify({
          type: "level_up",
          level: newLevel,
          stageName: stage.name,
          bonusCredits: CREDITS_PRICING.LEVEL_UP_BONUS_CREDITS,
        }),
      },
      agentName: aiProfile.name,
    });
  }

  return { newMessageCount, newLevel, didLevelUp, newCompatibility };
}

export const sendVirtualGift = mutation({
  args: {
    conversationId: v.id("aiConversations"),
    giftId: v.string(),
  },
  returns: v.object({
    giftName: v.string(),
    creditsSpent: v.number(),
    bondXp: v.number(),
    newCredits: v.number(),
    leveledUpTo: v.optional(v.number()),
  }),
  handler: async (ctx, { conversationId, giftId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      throw new Error("Conversation not found");
    }

    const gift = await resolveVirtualGiftBySlug(ctx, giftId);
    if (!gift || !gift.isActive) {
      throw new Error("Gift not found");
    }

    const [aiProfile, userProfile] = await Promise.all([
      ctx.db.get(conversation.aiProfileId),
      ctx.db
        .query("profile")
        .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
        .unique(),
    ]);

    if (!aiProfile) {
      throw new Error("Profile not found");
    }
    if (!userProfile) {
      throw new Error("User profile not found");
    }

    const isPremium = Boolean(userProfile.isPremium);
    const effectivePrice = getEffectiveGiftPrice(
      {
        id: gift.id,
        name: gift.name,
        credits: gift.credits,
        bondXp: gift.bondXp,
        tagline: gift.tagline,
        icon: "coffee",
        includesVoiceNote: gift.includesVoiceNote,
      },
      isPremium,
    );
    const currentCredits = userProfile.credits ?? 0;

    if (currentCredits < effectivePrice) {
      throw new Error("Insufficient credits");
    }

    const remainingCredits = currentCredits - effectivePrice;
    await ctx.db.patch(userProfile._id, {
      credits: remainingCredits,
    });

    const freshProfile = { ...userProfile, credits: remainingCredits };

    await ctx.db.insert("conversationGifts", {
      conversationId,
      userId: user._id,
      aiProfileId: conversation.aiProfileId,
      giftId: gift.id,
      giftName: gift.name,
      creditsSpent: effectivePrice,
      bondXp: gift.bondXp,
      createdAt: Date.now(),
    });

    const levelResult = await applyBondXpAndLevelUp(
      ctx,
      conversation,
      aiProfile,
      freshProfile,
      gift.bondXp,
      gift.bondXp >= 25 ? 2 : 1,
    );

    const giftMemoryFact = `Gifted me a ${gift.name}`;
    const existingMemories = await ctx.db
      .query("conversationMemories")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", conversationId),
      )
      .collect();
    if (
      !existingMemories.some(
        (m) => m.fact.toLowerCase() === giftMemoryFact.toLowerCase(),
      )
    ) {
      await ctx.db.insert("conversationMemories", {
        conversationId,
        userId: user._id,
        aiProfileId: conversation.aiProfileId,
        fact: giftMemoryFact,
        category: "moments",
        source: "auto",
        createdAt: Date.now(),
      });
    }

    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId: user._id,
      message: {
        role: "assistant",
        content: JSON.stringify({
          type: "gift_sent",
          giftId: gift.id,
          giftName: gift.name,
          bondXp: gift.bondXp,
          creditsSpent: effectivePrice,
          icon: gift.icon,
        }),
      },
      agentName: aiProfile.name,
    });

    await ctx.db.patch(conversationId, {
      lastMessageAt: Date.now(),
      lastMessagePreview: `Sent a ${gift.name} (+${gift.bondXp} Bond XP)`,
      lastMessageRole: "assistant",
    });

    await incrementDailyMissionMetric(ctx, user._id, "engagementActions", 1);

    await ctx.scheduler.runAfter(
      0,
      internal.features.ai.engagementActions.generateGiftReaction,
      {
        conversationId,
        giftId: gift.id,
      },
    );

    const updatedProfile = await ctx.db.get(userProfile._id);
    return {
      giftName: gift.name,
      creditsSpent: effectivePrice,
      bondXp: gift.bondXp,
      newCredits: updatedProfile?.credits ?? remainingCredits,
      leveledUpTo: levelResult.didLevelUp ? levelResult.newLevel : undefined,
    };
  },
});

export const recordMiniGameStartInternal = internalMutation({
  args: {
    userId: v.string(),
    chargeMode: v.union(
      v.literal("premium"),
      v.literal("free_daily"),
      v.literal("credits"),
    ),
    creditCost: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { userId, chargeMode, creditCost }) => {
    const userProfile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", userId))
      .unique();

    if (!userProfile) {
      throw new Error("User profile not found");
    }

    if (chargeMode === "free_daily") {
      const today = getUtcDateKey(0);
      const usedToday =
        userProfile.dailyFreeGamesDate === today
          ? (userProfile.dailyFreeGamesUsed ?? 0)
          : 0;
      if (usedToday >= 1) {
        throw new Error("Daily free game already used");
      }
      await ctx.db.patch(userProfile._id, {
        dailyFreeGamesDate: today,
        dailyFreeGamesUsed: usedToday + 1,
      });
      return null;
    }

    if (chargeMode === "credits") {
      const credits = userProfile.credits ?? 0;
      if (credits < creditCost) {
        throw new Error("Insufficient credits");
      }
      await ctx.db.patch(userProfile._id, {
        credits: credits - creditCost,
      });
    }

    return null;
  },
});

const miniGameTypeValidator = v.union(
  v.literal("would_you_rather"),
  v.literal("two_truths"),
  v.literal("truth_or_dare"),
  v.literal("vibe_check"),
);

export const completeMiniGame = mutation({
  args: {
    conversationId: v.id("aiConversations"),
    gameType: miniGameTypeValidator,
    title: v.string(),
    scoreLabel: v.string(),
    summary: v.string(),
    compatibilityBoost: v.optional(v.number()),
  },
  returns: v.object({
    bondXp: v.number(),
    newLevel: v.number(),
    didLevelUp: v.boolean(),
    newCompatibility: v.number(),
  }),
  handler: async (
    ctx,
    { conversationId, gameType, title, scoreLabel, summary, compatibilityBoost },
  ) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== user._id) {
      throw new Error("Conversation not found");
    }

    const [aiProfile, userProfile] = await Promise.all([
      ctx.db.get(conversation.aiProfileId),
      ctx.db
        .query("profile")
        .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
        .unique(),
    ]);
    if (!aiProfile) {
      throw new Error("Profile not found");
    }

    const catalogItem = getMiniGameCatalogItem(gameType as MiniGameType);
    const bondXp = catalogItem.bondXp;
    const clampedCompatibilityBoost =
      gameType === "vibe_check"
        ? Math.min(8, Math.max(0, Math.round(compatibilityBoost ?? 0)))
        : 0;

    const levelResult = await applyBondXpAndLevelUp(
      ctx,
      conversation,
      aiProfile,
      userProfile,
      bondXp,
      clampedCompatibilityBoost,
    );

    const safeTitle = title.trim().slice(0, 80) || catalogItem.title;
    const safeScoreLabel = scoreLabel.trim().slice(0, 60);
    const safeSummary = summary.trim().slice(0, 200);

    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId: user._id,
      message: {
        role: "assistant",
        content: JSON.stringify({
          type: "game_result",
          gameType,
          title: safeTitle,
          scoreLabel: safeScoreLabel,
          summary: safeSummary,
          bondXp,
        }),
      },
      agentName: aiProfile.name,
    });

    await ctx.db.patch(conversationId, {
      lastMessageAt: Date.now(),
      lastMessagePreview: `Played ${safeTitle}: ${safeScoreLabel}`,
      lastMessageRole: "assistant",
    });

    await incrementDailyMissionMetric(ctx, user._id, "gamesPlayed", 1);

    await ctx.scheduler.runAfter(
      0,
      internal.features.ai.engagementActions.generateMiniGameReaction,
      {
        conversationId,
        title: safeTitle,
        scoreLabel: safeScoreLabel,
        summary: safeSummary,
      },
    );

    return {
      bondXp,
      newLevel: levelResult.newLevel,
      didLevelUp: levelResult.didLevelUp,
      newCompatibility: levelResult.newCompatibility,
    };
  },
});

export const recordVoiceNoteInternal = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    audioKey: v.string(),
    transcript: v.string(),
    durationSec: v.number(),
    chargeMode: v.union(
      v.literal("premium"),
      v.literal("free_trial"),
      v.literal("credits"),
      v.literal("gift_bonus"),
    ),
  },
  returns: v.null(),
  handler: async (
    ctx,
    { conversationId, userId, audioKey, transcript, durationSec, chargeMode },
  ) => {
    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== userId) {
      throw new Error("Conversation not found");
    }

    const [aiProfile, userProfile] = await Promise.all([
      ctx.db.get(conversation.aiProfileId),
      ctx.db
        .query("profile")
        .withIndex("by_auth_user_id", (q) => q.eq("authUserId", userId))
        .unique(),
    ]);
    if (!aiProfile) {
      throw new Error("Profile not found");
    }

    if (chargeMode === "free_trial") {
      if (!userProfile) {
        throw new Error("User profile not found");
      }
      const used = userProfile.freeVoiceNotesUsed ?? 0;
      if (used >= 1) {
        throw new Error("Free voice note already used");
      }
      await ctx.db.patch(userProfile._id, {
        freeVoiceNotesUsed: used + 1,
      });
    } else if (chargeMode === "credits") {
      if (!userProfile) {
        throw new Error("User profile not found");
      }
      const credits = userProfile.credits ?? 0;
      if (credits < CREDITS_PRICING.VOICE_NOTE_COST) {
        throw new Error("Insufficient credits");
      }
      await ctx.db.patch(userProfile._id, {
        credits: credits - CREDITS_PRICING.VOICE_NOTE_COST,
      });
    }

    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId,
      message: {
        role: "assistant",
        content: JSON.stringify({
          type: "voice_note",
          audioKey,
          transcript,
          durationSec,
        }),
      },
      agentName: aiProfile.name,
    });

    await ctx.db.patch(conversationId, {
      lastMessageAt: Date.now(),
      lastMessagePreview: "Voice note",
      lastMessageRole: "assistant",
    });

    if (chargeMode !== "gift_bonus") {
      await incrementDailyMissionMetric(ctx, userId, "engagementActions", 1);
    }

    return null;
  },
});
