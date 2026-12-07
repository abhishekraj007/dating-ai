import { v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "../../_generated/server";
import type { Id } from "../../_generated/dataModel";
import { components } from "../../_generated/api";
import { saveMessage } from "@convex-dev/agent";
import { PushNotifications } from "@convex-dev/expo-push-notifications";
import { authComponent } from "../../lib/betterAuth";
import { r2 } from "../../uploads";
import { CREDITS_PRICING } from "../credits/pricing";
import { incrementDailyMissionMetric } from "../credits/missions";
import { buildAiProfileAvatarUrl } from "../../lib/aiProfileAvatar";
import {
  listActiveCoupleScenes,
  resolveCoupleSceneBySlug,
} from "./catalog";
import { COUPLE_SCENES } from "./coupleScenes";
import { applyBondXpAndLevelUp } from "./engagement";

const pushNotifications = new PushNotifications<string>(
  components.pushNotifications,
  {
    logLevel: "INFO",
  },
);

/**
 * Returns ISO week string like "2026-W49" in UTC for weekly Pro couple photo perks.
 */
export function getIsoWeekKey(timestamp = Date.now()): string {
  const date = new Date(timestamp);
  const utc = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

async function resolveStoredAssetUrl(
  ctx: QueryCtx | MutationCtx,
  key: string | undefined,
): Promise<string | null> {
  if (!key) return null;
  try {
    if (key.startsWith("convex:")) {
      const storageId = key.slice(7) as Id<"_storage">;
      return await ctx.storage.getUrl(storageId);
    }
    return await r2.getUrl(key);
  } catch (error) {
    console.warn("Failed to resolve stored asset URL:", key, error);
    return null;
  }
}

export const generateSelfieUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }
    return await ctx.storage.generateUploadUrl();
  },
});

export const saveUserSelfie = mutation({
  args: {
    storageId: v.id("_storage"),
  },
  returns: v.object({
    selfieKey: v.string(),
  }),
  handler: async (ctx, { storageId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const profile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();
    if (!profile) {
      throw new Error("Profile not found");
    }

    const previousKey = profile.userSelfieKey;
    if (previousKey?.startsWith("convex:")) {
      try {
        await ctx.storage.delete(previousKey.slice(7) as Id<"_storage">);
      } catch {
        // Ignore missing previous blob
      }
    }

    const selfieKey = `convex:${storageId}`;
    await ctx.db.patch(profile._id, {
      userSelfieKey: selfieKey,
      userSelfieUpdatedAt: Date.now(),
    });

    return { selfieKey };
  },
});

export const deleteUserSelfie = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const profile = await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
      .unique();
    if (!profile) {
      return null;
    }

    if (profile.userSelfieKey?.startsWith("convex:")) {
      try {
        await ctx.storage.delete(
          profile.userSelfieKey.slice(7) as Id<"_storage">,
        );
      } catch {
        // Ignore cleanup failure
      }
    }

    await ctx.db.patch(profile._id, {
      userSelfieKey: undefined,
      userSelfieUpdatedAt: undefined,
    });

    return null;
  },
});

export const getCouplePhotoStatus = query({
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

    const [profile, photoRows] = await Promise.all([
      ctx.db
        .query("profile")
        .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
        .unique(),
      ctx.db
        .query("couplePhotos")
        .withIndex("by_conversation", (q) =>
          q.eq("conversationId", conversationId),
        )
        .order("desc")
        .take(30),
    ]);

    const isPremium = Boolean(profile?.isPremium);
    const credits = profile?.credits ?? 0;
    const currentWeek = getIsoWeekKey();
    const hasSelfie = Boolean(profile?.userSelfieKey);
    const hasFreeFirstPhoto = (profile?.freeCouplePhotosUsed ?? 0) < 1;
    const hasFreeWeeklyProPhoto =
      isPremium && profile?.proWeeklyCouplePhotoWeek !== currentWeek;
    const baseCost = isPremium
      ? CREDITS_PRICING.COUPLE_PHOTO_PRO_COST
      : CREDITS_PRICING.COUPLE_PHOTO_COST;
    const effectiveCost =
      hasFreeFirstPhoto || hasFreeWeeklyProPhoto ? 0 : baseCost;

    const [selfieUrl, resolvedPhotos, activeScenes] = await Promise.all([
      resolveStoredAssetUrl(ctx, profile?.userSelfieKey),
      Promise.all(
        photoRows.map(async (row) => ({
          ...row,
          imageUrl: await resolveStoredAssetUrl(ctx, row.imageKey),
        })),
      ),
      listActiveCoupleScenes(ctx),
    ]);

    return {
      hasSelfie,
      selfieUrl,
      isPremium,
      credits,
      hasFreeFirstPhoto,
      hasFreeWeeklyProPhoto,
      baseCost,
      effectiveCost,
      bondXpPerPhoto: CREDITS_PRICING.COUPLE_PHOTO_BOND_XP,
      scenes: activeScenes,
      photos: resolvedPhotos,
    };
  },
});

export const getCouplePhotoGenerationContextInternal = internalQuery({
  args: {
    conversationId: v.id("aiConversations"),
    userId: v.string(),
  },
  handler: async (ctx, { conversationId, userId }) => {
    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== userId) {
      return null;
    }

    const [aiProfile, userProfile] = await Promise.all([
      ctx.db.get(conversation.aiProfileId),
      ctx.db
        .query("profile")
        .withIndex("by_auth_user_id", (q) => q.eq("authUserId", userId))
        .unique(),
    ]);

    if (!aiProfile || !userProfile) {
      return null;
    }

    const companionAvatarUrl =
      buildAiProfileAvatarUrl(aiProfile._id, aiProfile.avatarImageKey, {
        imageWidth: 1024,
        imageQuality: 92,
      }) ?? (await resolveStoredAssetUrl(ctx, aiProfile.avatarImageKey));
    const userSelfieUrl = await resolveStoredAssetUrl(
      ctx,
      userProfile.userSelfieKey,
    );

    return {
      conversation,
      aiProfile,
      userProfile,
      companionAvatarUrl,
      userSelfieUrl,
      currentWeekKey: getIsoWeekKey(),
    };
  },
});

export const saveCouplePhotoInternal = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    sceneId: v.string(),
    sceneTitle: v.string(),
    prompt: v.string(),
    imageKey: v.string(),
    chargeMode: v.union(
      v.literal("free_first"),
      v.literal("pro_weekly"),
      v.literal("credits"),
      v.literal("proactive_locked"),
    ),
    creditCost: v.number(),
    source: v.union(
      v.literal("user"),
      v.literal("invite"),
      v.literal("proactive"),
    ),
  },
  returns: v.object({
    photoId: v.id("couplePhotos"),
    isLocked: v.boolean(),
  }),
  handler: async (
    ctx,
    {
      conversationId,
      userId,
      sceneId,
      sceneTitle,
      prompt,
      imageKey,
      chargeMode,
      creditCost,
      source,
    },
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
    if (!aiProfile || !userProfile) {
      throw new Error("Profile not found");
    }

    let freshProfile = userProfile;

    if (chargeMode === "free_first") {
      const used = userProfile.freeCouplePhotosUsed ?? 0;
      await ctx.db.patch(userProfile._id, {
        freeCouplePhotosUsed: used + 1,
      });
    } else if (chargeMode === "pro_weekly") {
      const weekKey = getIsoWeekKey();
      await ctx.db.patch(userProfile._id, {
        proWeeklyCouplePhotoWeek: weekKey,
      });
    } else if (chargeMode === "credits") {
      const credits = userProfile.credits ?? 0;
      if (credits < creditCost) {
        throw new Error("Insufficient credits");
      }
      const nextCredits = credits - creditCost;
      await ctx.db.patch(userProfile._id, { credits: nextCredits });
      freshProfile = { ...userProfile, credits: nextCredits };
    }

    const isLocked = chargeMode === "proactive_locked";
    const unlockCost = userProfile.isPremium
      ? CREDITS_PRICING.COUPLE_PHOTO_PRO_COST
      : CREDITS_PRICING.COUPLE_PHOTO_COST;

    const photoId = await ctx.db.insert("couplePhotos", {
      conversationId,
      userId,
      aiProfileId: conversation.aiProfileId,
      sceneId,
      sceneTitle,
      prompt,
      imageKey,
      isLocked,
      unlockCost,
      source,
      createdAt: Date.now(),
    });

    if (!isLocked) {
      await applyBondXpAndLevelUp(
        ctx,
        conversation,
        aiProfile,
        freshProfile,
        CREDITS_PRICING.COUPLE_PHOTO_BOND_XP,
        2,
      );
      await incrementDailyMissionMetric(ctx, userId, "engagementActions", 1);
    }

    const now = Date.now();
    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId,
      message: {
        role: "assistant",
        content: JSON.stringify({
          type: "couple_photo",
          photoId,
          imageKey,
          sceneId,
          sceneTitle,
          isLocked,
          unlockCost,
          bondXp: CREDITS_PRICING.COUPLE_PHOTO_BOND_XP,
        }),
      },
      agentName: aiProfile.name,
    });

    const preview = isLocked
      ? `Sent a surprise photo of us (${sceneTitle})`
      : `Took a photo together: ${sceneTitle}`;

    await ctx.db.patch(conversationId, {
      lastMessageAt: now,
      lastMessagePreview: preview,
      lastMessageRole: source === "proactive" ? "proactive" : "assistant",
      ...(source === "proactive"
        ? { lastProactiveAt: now, lastProactivePhotoAt: now }
        : {}),
    });

    if (source === "proactive") {
      try {
        const pushStatus = await pushNotifications.getStatusForUser(ctx, {
          userId,
        });
        if (pushStatus.hasToken && !pushStatus.paused) {
          await pushNotifications.sendPushNotification(ctx, {
            userId,
            notification: {
              title: aiProfile.name,
              body: `Sent a photo of the two of you together (${sceneTitle})`,
              data: { conversationId },
            },
          });
        }
      } catch (error) {
        console.warn("Proactive photo push skipped:", error);
      }
    }

    return { photoId, isLocked };
  },
});

export const unlockCouplePhoto = mutation({
  args: {
    photoId: v.id("couplePhotos"),
  },
  returns: v.object({
    unlocked: v.boolean(),
    creditsSpent: v.number(),
  }),
  handler: async (ctx, { photoId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const photo = await ctx.db.get(photoId);
    if (!photo || photo.userId !== user._id) {
      throw new Error("Photo not found");
    }

    if (!photo.isLocked) {
      return { unlocked: true, creditsSpent: 0 };
    }

    const [conversation, userProfile] = await Promise.all([
      ctx.db.get(photo.conversationId),
      ctx.db
        .query("profile")
        .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
        .unique(),
    ]);

    if (!conversation || !userProfile) {
      throw new Error("Conversation not found");
    }

    const aiProfile = await ctx.db.get(conversation.aiProfileId);
    if (!aiProfile) {
      throw new Error("Profile not found");
    }

    const isPremium = Boolean(userProfile.isPremium);
    const weekKey = getIsoWeekKey();
    const hasFreeWeeklyProPhoto =
      isPremium && userProfile.proWeeklyCouplePhotoWeek !== weekKey;
    const cost = hasFreeWeeklyProPhoto
      ? 0
      : isPremium
        ? CREDITS_PRICING.COUPLE_PHOTO_PRO_COST
        : CREDITS_PRICING.COUPLE_PHOTO_COST;

    let freshProfile = userProfile;
    if (hasFreeWeeklyProPhoto) {
      await ctx.db.patch(userProfile._id, {
        proWeeklyCouplePhotoWeek: weekKey,
      });
    } else {
      const credits = userProfile.credits ?? 0;
      if (credits < cost) {
        throw new Error("Insufficient credits");
      }
      const nextCredits = credits - cost;
      await ctx.db.patch(userProfile._id, { credits: nextCredits });
      freshProfile = { ...userProfile, credits: nextCredits };
    }

    await ctx.db.patch(photoId, { isLocked: false });

    await applyBondXpAndLevelUp(
      ctx,
      conversation,
      aiProfile,
      freshProfile,
      CREDITS_PRICING.COUPLE_PHOTO_BOND_XP,
      2,
    );
    await incrementDailyMissionMetric(ctx, user._id, "engagementActions", 1);

    return { unlocked: true, creditsSpent: cost };
  },
});

export const sendCouplePhotoInviteInternal = internalMutation({
  args: {
    conversationId: v.id("aiConversations"),
    sceneId: v.string(),
    sceneTitle: v.optional(v.string()),
    pitch: v.string(),
    isProactive: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (
    ctx,
    { conversationId, sceneId, sceneTitle, pitch, isProactive },
  ) => {
    const conversation = await ctx.db.get(conversationId);
    if (!conversation) return null;

    const aiProfile = await ctx.db.get(conversation.aiProfileId);
    if (!aiProfile) return null;

    const activeScenes = await listActiveCoupleScenes(ctx);
    const scene =
      (await resolveCoupleSceneBySlug(ctx, sceneId)) ??
      activeScenes[0] ??
      COUPLE_SCENES[0];
    const resolvedTitle = sceneTitle?.trim() || scene.title;

    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId: conversation.userId,
      message: {
        role: "assistant",
        content: JSON.stringify({
          type: "couple_photo_invite",
          sceneId: scene.id,
          sceneTitle: resolvedTitle,
          pitch,
        }),
      },
      agentName: aiProfile.name,
    });

    const now = Date.now();
    await ctx.db.patch(conversationId, {
      lastMessageAt: now,
      lastMessagePreview: pitch,
      lastMessageRole: isProactive ? "proactive" : "assistant",
      ...(isProactive
        ? { lastProactiveAt: now, lastProactivePhotoAt: now }
        : {}),
    });

    if (isProactive) {
      try {
        const pushStatus = await pushNotifications.getStatusForUser(ctx, {
          userId: conversation.userId,
        });
        if (pushStatus.hasToken && !pushStatus.paused) {
          await pushNotifications.sendPushNotification(ctx, {
            userId: conversation.userId,
            notification: {
              title: aiProfile.name,
              body: pitch,
              data: { conversationId },
            },
          });
        }
      } catch (error) {
        console.warn("Proactive invite push skipped:", error);
      }
    }

    return null;
  },
});
