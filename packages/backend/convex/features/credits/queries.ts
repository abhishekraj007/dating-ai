import { query } from "../../_generated/server";
import { v } from "convex/values";
import * as Users from "../../model/user";
import { canUserAccessChat } from "./access";
import { CREDITS_PRICING } from "./pricing";

export function getUtcDateKey(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return date.toISOString().slice(0, 10);
}

export function getCheckInRewardForStreak(
  streak: number,
  isPremium = false,
): number {
  if (!isPremium) {
    return CREDITS_PRICING.DAILY_CHECKIN_FREE_CREDITS;
  }
  return Math.min(
    CREDITS_PRICING.DAILY_CHECKIN_MAX_CREDITS,
    CREDITS_PRICING.DAILY_CHECKIN_MIN_CREDITS + Math.max(0, streak - 1),
  );
}

/**
 * Get user's current credit balance, premium status, daily free messages, and streak.
 */
export const getUserCredits = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      credits: v.number(),
      isPremium: v.boolean(),
      canAccessChat: v.boolean(),
      name: v.string(),
      dailyFreeMessagesRemaining: v.number(),
      dailyFreeMessagesLimit: v.number(),
      currentStreak: v.number(),
      longestStreak: v.number(),
      hasCheckedInToday: v.boolean(),
      nextCheckInReward: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const userData = await Users.getUserAndProfile(ctx);
    if (!userData) {
      return null;
    }

    const profile = userData.profile;
    const isPremium = Boolean(profile?.isPremium);
    const today = getUtcDateKey(0);
    const yesterday = getUtcDateKey(-1);

    const usedToday =
      profile?.dailyFreeMessagesDate === today
        ? (profile?.dailyFreeMessagesUsed ?? 0)
        : 0;
    const dailyFreeMessagesRemaining = isPremium
      ? CREDITS_PRICING.DAILY_FREE_MESSAGES
      : Math.max(0, CREDITS_PRICING.DAILY_FREE_MESSAGES - usedToday);

    const lastCheckInDate = profile?.lastCheckInDate;
    const hasCheckedInToday = lastCheckInDate === today;
    const storedStreak = profile?.currentStreak ?? 0;
    const currentStreak =
      hasCheckedInToday || lastCheckInDate === yesterday ? storedStreak : 0;
    const nextStreak = hasCheckedInToday ? currentStreak : currentStreak + 1;

    const creditsBalance = profile?.credits ?? 0;
    const canAccessChat = await canUserAccessChat(
      ctx,
      userData.userMetadata._id,
      creditsBalance,
      isPremium,
    );

    return {
      credits: creditsBalance,
      isPremium,
      canAccessChat,
      name: profile?.name ?? userData.userMetadata.name ?? "",
      dailyFreeMessagesRemaining,
      dailyFreeMessagesLimit: CREDITS_PRICING.DAILY_FREE_MESSAGES,
      currentStreak,
      longestStreak: profile?.longestStreak ?? currentStreak,
      hasCheckedInToday,
      nextCheckInReward: getCheckInRewardForStreak(nextStreak, isPremium),
    };
  },
});
