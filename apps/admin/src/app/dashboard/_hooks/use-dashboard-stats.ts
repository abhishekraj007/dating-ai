"use client";

import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@dating-ai/backend/convex/_generated/api";

export function useDashboardStats() {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const userData = useQuery(
    api.user.fetchUserAndProfile,
    isAuthenticated ? {} : "skip",
  );
  const canQueryAdmin = isAuthenticated && userData?.profile?.isAdmin === true;

  const userStats = useQuery(
    api.user.adminUserStats,
    canQueryAdmin ? {} : "skip",
  );
  const jobs = useQuery(
    (api as any).features.ai.profileGeneration.getProfileGenerationJobs,
    canQueryAdmin ? {} : "skip",
  ) as Array<{ status?: string }> | null | undefined;

  const runningJobsCount =
    jobs?.filter((job) => job.status === "queued" || job.status === "processing")
      .length ?? 0;
  const failedJobsCount =
    jobs?.filter((job) => job.status === "failed").length ?? 0;

  const isLoadingStats =
    authLoading ||
    (isAuthenticated && userData === undefined) ||
    (canQueryAdmin && (userStats === undefined || jobs === undefined));

  return {
    userData,
    userStats,
    runningJobsCount,
    failedJobsCount,
    isLoadingStats,
  };
}
