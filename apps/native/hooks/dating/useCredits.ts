import { api } from "@dating-ai/backend";
import { useMutation } from "convex/react";
import { useQuery } from "convex-helpers/react/cache";

export const CREDIT_COSTS = {
  TEXT_MESSAGE: 1,
  IMAGE_REQUEST: 5,
  VIDEO_REQUEST: 200,
  INNER_THOUGHT: 2,
} as const;

export type CreditAction = keyof typeof CREDIT_COSTS;

export function useCredits() {
  const credits = useQuery(api.features.credits.queries.getUserCredits, {});
  const claimDailyCheckInMutation = useMutation(
    api.features.credits.mutations.claimDailyCheckIn,
  );

  const currentCredits = credits?.credits ?? 0;
  const isPremium = credits?.isPremium ?? false;
  const canAccessChat = credits?.canAccessChat ?? isPremium;
  const dailyFreeMessagesRemaining = credits?.dailyFreeMessagesRemaining ?? 0;
  const dailyFreeMessagesLimit = credits?.dailyFreeMessagesLimit ?? 10;
  const currentStreak = credits?.currentStreak ?? 0;
  const longestStreak = credits?.longestStreak ?? 0;
  const hasCheckedInToday = credits?.hasCheckedInToday ?? false;
  const nextCheckInReward = credits?.nextCheckInReward ?? 3;

  const hasEnoughCredits = (action: CreditAction): boolean => {
    return currentCredits >= CREDIT_COSTS[action];
  };

  const getRequiredCredits = (action: CreditAction): number => {
    return CREDIT_COSTS[action];
  };

  const canSendFreeText = isPremium || dailyFreeMessagesRemaining > 0;

  return {
    credits: currentCredits,
    isPremium,
    canAccessChat,
    isLoading: credits === undefined,
    dailyFreeMessagesRemaining,
    dailyFreeMessagesLimit,
    currentStreak,
    longestStreak,
    hasCheckedInToday,
    nextCheckInReward,
    canSendFreeText,
    claimDailyCheckIn: () => claimDailyCheckInMutation({}),
    hasEnoughCredits,
    getRequiredCredits,
  };
}
