"use client";

import { ProtectedRoute } from "@/components/protected-route";
import { PageShell } from "@/components/admin/page-shell";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DashboardAudienceBreakdown } from "./_components/dashboard-audience-breakdown";
import { DashboardMetrics } from "./_components/dashboard-metrics";
import { ProfileGeneratorButton } from "./_components/profile-generator-button";
import { useDashboardStats } from "./_hooks/use-dashboard-stats";
import { useProfileGenerator } from "./_hooks/use-profile-generator";

export default function DashboardPage() {
  const {
    userData,
    userStats,
    runningJobsCount,
    failedJobsCount,
    isLoadingStats,
  } = useDashboardStats();
  const { isGenerating, triggerProfileGeneration } = useProfileGenerator();

  return (
    <ProtectedRoute>
      <PageShell>
        <PageHeader
          title="Dashboard"
          subtitle="Overview of admin operations and registered user growth."
          actions={
            <ProfileGeneratorButton
              isGenerating={isGenerating}
              onGenerate={triggerProfileGeneration}
            />
          }
        />

        <DashboardMetrics
          userStats={userStats}
          runningJobsCount={runningJobsCount}
          failedJobsCount={failedJobsCount}
          isLoading={isLoadingStats}
        />

        <DashboardAudienceBreakdown
          userStats={userStats}
          isLoading={isLoadingStats}
        />

        {userData === undefined ? (
          <Skeleton className="h-28 w-full rounded-2xl" />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                Welcome back,{" "}
                {userData?.profile?.name || userData?.userMetadata?.name}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Use this panel to monitor user signups, trigger new AI profile
                generation manually, and inspect generation quality from the
                Characters page.
              </p>
            </CardContent>
          </Card>
        )}
      </PageShell>
    </ProtectedRoute>
  );
}
