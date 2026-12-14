"use client";

import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";
import { Activity, Crown, UserCheck, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export interface DashboardUserStats {
  totalUsers: number;
  premiumUsers: number;
  adminUsers: number;
  onboardedUsers: number;
  newUsersLast7Days: number;
  platformBreakdown: {
    ios: number;
    android: number;
    web: number;
    unknown: number;
  };
  topCountries: Array<{
    countryCode: string;
    count: number;
  }>;
  unknownCountryCount: number;
}

interface DashboardMetricsProps {
  userStats: DashboardUserStats | undefined;
  runningJobsCount: number;
  failedJobsCount: number;
  isLoading: boolean;
}

interface MetricCardItem {
  key: string;
  title: string;
  value: string;
  subtitle: string;
  icon: ReactNode;
  href?: ComponentProps<typeof Link>["href"];
  isDestructive?: boolean;
}

function formatPercent(part: number, total: number) {
  if (total <= 0) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

export function DashboardMetrics({
  userStats,
  runningJobsCount,
  failedJobsCount,
  isLoading,
}: DashboardMetricsProps) {
  const totalUsers = userStats?.totalUsers ?? 0;
  const premiumUsers = userStats?.premiumUsers ?? 0;
  const onboardedUsers = userStats?.onboardedUsers ?? 0;
  const newUsersLast7Days = userStats?.newUsersLast7Days ?? 0;

  const cards: MetricCardItem[] = [
    {
      key: "total-users",
      title: "Total Users",
      value: totalUsers.toLocaleString(),
      subtitle: `+${newUsersLast7Days.toLocaleString()} in last 7 days`,
      icon: <Users className="h-4 w-4 text-muted-foreground" />,
      href: "/users",
    },
    {
      key: "premium-users",
      title: "Premium Users",
      value: premiumUsers.toLocaleString(),
      subtitle: `${formatPercent(premiumUsers, totalUsers)} of total users`,
      icon: <Crown className="h-4 w-4 text-muted-foreground" />,
    },
    {
      key: "onboarded-users",
      title: "Onboarded",
      value: onboardedUsers.toLocaleString(),
      subtitle: `${formatPercent(onboardedUsers, totalUsers)} completed onboarding`,
      icon: <UserCheck className="h-4 w-4 text-muted-foreground" />,
    },
    {
      key: "generation-jobs",
      title: "Generation Jobs",
      value: `${runningJobsCount.toLocaleString()} active`,
      subtitle: `${failedJobsCount.toLocaleString()} failed`,
      icon: <Activity className="h-4 w-4 text-muted-foreground" />,
      isDestructive: failedJobsCount > 0,
    },
  ];

  return (
    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((item) => {
        const cardContent = (
          <Card
            size="sm"
            className={
              item.href
                ? "h-full transition-colors hover:bg-muted/40"
                : undefined
            }
          >
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {item.title}
              </CardTitle>
              {item.icon}
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <>
                  <Skeleton className="h-8 w-20" />
                  <Skeleton className="mt-2 h-3.5 w-28" />
                </>
              ) : (
                <>
                  <div className="text-2xl font-semibold tabular-nums">
                    {item.value}
                  </div>
                  <p
                    className={
                      item.isDestructive
                        ? "mt-1 text-xs font-medium text-destructive"
                        : "mt-1 text-xs text-muted-foreground"
                    }
                  >
                    {item.subtitle}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        );

        if (item.href) {
          return (
            <Link
              key={item.key}
              href={item.href}
              className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {cardContent}
            </Link>
          );
        }

        return <div key={item.key}>{cardContent}</div>;
      })}
    </div>
  );
}
