import { v } from "convex/values";
import { mutation, query, type MutationCtx } from "../../_generated/server";
import { authComponent } from "../../lib/betterAuth";
import { CREDITS_PRICING } from "./pricing";
import { getUtcDateKey } from "./queries";

export type DailyMissionMetricField =
  | "messagesSent"
  | "gamesPlayed"
  | "engagementActions";

export interface DailyMissionDefinition {
  id: string;
  title: string;
  description: string;
  field: DailyMissionMetricField;
  target: number;
  rewardCredits: number;
}

export const DAILY_MISSIONS: ReadonlyArray<DailyMissionDefinition> = [
  {
    id: "messages_3",
    title: "Keep the spark alive",
    description: "Send 3 messages in chat today",
    field: "messagesSent",
    target: 3,
    rewardCredits: CREDITS_PRICING.DAILY_MISSION_REWARD,
  },
  {
    id: "play_game",
    title: "Game night",
    description: "Play any mini-game with a match",
    field: "gamesPlayed",
    target: 1,
    rewardCredits: CREDITS_PRICING.DAILY_MISSION_REWARD,
  },
  {
    id: "deep_engage",
    title: "Closer connection",
    description: "Try a Story Date, Thought Peek, Voice Note, or Gift",
    field: "engagementActions",
    target: 1,
    rewardCredits: CREDITS_PRICING.DAILY_DEEP_MISSION_REWARD,
  },
];

export const ALL_MISSIONS_BONUS_ID = "all_complete";

/**
 * Increment a user's UTC-day mission counter inside any mutation.
 */
export async function incrementDailyMissionMetric(
  ctx: MutationCtx,
  userId: string,
  field: DailyMissionMetricField,
  delta = 1,
): Promise<void> {
  if (delta <= 0) return;
  const dateKey = getUtcDateKey(0);

  const existing = await ctx.db
    .query("dailyMissionProgress")
    .withIndex("by_user_date", (q) =>
      q.eq("userId", userId).eq("dateKey", dateKey),
    )
    .unique();

  if (!existing) {
    await ctx.db.insert("dailyMissionProgress", {
      userId,
      dateKey,
      messagesSent: field === "messagesSent" ? delta : 0,
      gamesPlayed: field === "gamesPlayed" ? delta : 0,
      engagementActions: field === "engagementActions" ? delta : 0,
      claimedMissionIds: [],
      updatedAt: Date.now(),
    });
    return;
  }

  await ctx.db.patch(existing._id, {
    [field]: (existing[field] ?? 0) + delta,
    updatedAt: Date.now(),
  });
}

export const getDailyMissions = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      return null;
    }

    const dateKey = getUtcDateKey(0);
    const [profile, row] = await Promise.all([
      ctx.db
        .query("profile")
        .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
        .unique(),
      ctx.db
        .query("dailyMissionProgress")
        .withIndex("by_user_date", (q) =>
          q.eq("userId", user._id).eq("dateKey", dateKey),
        )
        .unique(),
    ]);

    const isPremium = Boolean(profile?.isPremium);
    const claimedSet = new Set(row?.claimedMissionIds ?? []);

    const missions = DAILY_MISSIONS.map((mission) => {
      const rawValue = row ? row[mission.field] : 0;
      const progress = Math.min(mission.target, rawValue);
      const completed = rawValue >= mission.target;
      const claimed = claimedSet.has(mission.id);
      return {
        id: mission.id,
        title: mission.title,
        description: mission.description,
        progress,
        target: mission.target,
        completed,
        claimed,
        rewardCredits: isPremium
          ? mission.rewardCredits
          : CREDITS_PRICING.DAILY_MISSION_FREE_REWARD,
      };
    });

    const allCompleted = missions.every((mission) => mission.completed);
    const bonusClaimed = claimedSet.has(ALL_MISSIONS_BONUS_ID);
    const bonusCredits = isPremium
      ? CREDITS_PRICING.DAILY_ALL_MISSIONS_BONUS * 2
      : CREDITS_PRICING.DAILY_ALL_MISSIONS_FREE_BONUS;
    const unclaimedCount =
      missions.filter((m) => m.completed && !m.claimed).length +
      (allCompleted && !bonusClaimed ? 1 : 0);

    return {
      dateKey,
      isPremium,
      missions,
      allCompleted,
      bonusClaimed,
      bonusCredits,
      unclaimedCount,
    };
  },
});

export const claimDailyMission = mutation({
  args: {
    missionId: v.string(),
  },
  returns: v.object({
    rewardCredits: v.number(),
    newCredits: v.number(),
  }),
  handler: async (ctx, { missionId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const dateKey = getUtcDateKey(0);
    const [profile, row] = await Promise.all([
      ctx.db
        .query("profile")
        .withIndex("by_auth_user_id", (q) => q.eq("authUserId", user._id))
        .unique(),
      ctx.db
        .query("dailyMissionProgress")
        .withIndex("by_user_date", (q) =>
          q.eq("userId", user._id).eq("dateKey", dateKey),
        )
        .unique(),
    ]);

    if (!profile) {
      throw new Error("Profile not found");
    }
    if (!row) {
      throw new Error("Mission progress not found");
    }
    if (row.claimedMissionIds.includes(missionId)) {
      throw new Error("Mission already claimed");
    }

    const isPremium = Boolean(profile.isPremium);
    let rewardCredits = 0;

    if (missionId === ALL_MISSIONS_BONUS_ID) {
      const allCompleted = DAILY_MISSIONS.every(
        (mission) => row[mission.field] >= mission.target,
      );
      if (!allCompleted) {
        throw new Error("Complete all daily missions first");
      }
      rewardCredits = isPremium
        ? CREDITS_PRICING.DAILY_ALL_MISSIONS_BONUS * 2
        : CREDITS_PRICING.DAILY_ALL_MISSIONS_FREE_BONUS;
    } else {
      const mission = DAILY_MISSIONS.find((item) => item.id === missionId);
      if (!mission) {
        throw new Error("Mission not found");
      }
      if (row[mission.field] < mission.target) {
        throw new Error("Mission not yet completed");
      }
      rewardCredits = isPremium
        ? mission.rewardCredits
        : CREDITS_PRICING.DAILY_MISSION_FREE_REWARD;
    }

    const newCredits = (profile.credits ?? 0) + rewardCredits;
    await Promise.all([
      ctx.db.patch(profile._id, { credits: newCredits }),
      ctx.db.patch(row._id, {
        claimedMissionIds: [...row.claimedMissionIds, missionId],
        updatedAt: Date.now(),
      }),
    ]);

    return { rewardCredits, newCredits };
  },
});
