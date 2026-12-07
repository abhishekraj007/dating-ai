import { useState } from "react";
import { api } from "@dating-ai/backend";
import { useMutation } from "convex/react";
import { useQuery } from "convex-helpers/react/cache";

export function useDailyMissions() {
  const data = useQuery(api.features.credits.missions.getDailyMissions, {});
  const claimMutation = useMutation(
    api.features.credits.missions.claimDailyMission,
  );
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const claimMission = async (missionId: string) => {
    setClaimingId(missionId);
    try {
      return await claimMutation({ missionId });
    } finally {
      setClaimingId(null);
    }
  };

  return {
    isLoading: data === undefined,
    isPremium: data?.isPremium ?? false,
    missions: data?.missions ?? [],
    allCompleted: data?.allCompleted ?? false,
    bonusClaimed: data?.bonusClaimed ?? false,
    bonusCredits: data?.bonusCredits ?? 5,
    unclaimedCount: data?.unclaimedCount ?? 0,
    claimingId,
    claimMission,
  };
}
