"use client";

import { Globe2, Smartphone } from "lucide-react";
import { formatCountryName } from "@/app/users/_lib/user-display";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { DashboardUserStats } from "./dashboard-metrics";

interface DashboardAudienceBreakdownProps {
  userStats: DashboardUserStats | undefined;
  isLoading: boolean;
}

interface BreakdownRowProps {
  label: string;
  count: number;
  total: number;
}

function BreakdownRow({ label, count, total }: BreakdownRowProps) {
  const percent = total > 0 ? Math.round((count / total) * 100) : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="truncate font-medium">{label}</span>
        <span className="shrink-0 text-muted-foreground tabular-nums">
          {count.toLocaleString()} ({percent}%)
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-foreground/80 transition-all"
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </div>
    </div>
  );
}

export function DashboardAudienceBreakdown({
  userStats,
  isLoading,
}: DashboardAudienceBreakdownProps) {
  const totalUsers = userStats?.totalUsers ?? 0;
  const breakdown = userStats?.platformBreakdown;
  const topCountries = userStats?.topCountries ?? [];
  const unknownCountryCount = userStats?.unknownCountryCount ?? 0;

  const platformRows = [
    { key: "ios", label: "iOS", count: breakdown?.ios ?? 0 },
    { key: "android", label: "Android", count: breakdown?.android ?? 0 },
    { key: "web", label: "Web", count: breakdown?.web ?? 0 },
    ...(breakdown && breakdown.unknown > 0
      ? [{ key: "unknown", label: "Legacy / Unknown", count: breakdown.unknown }]
      : []),
  ];

  return (
    <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card size="sm">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Users by Platform
          </CardTitle>
          <Smartphone className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-full" />
            </div>
          ) : (
            platformRows.map((row) => (
              <BreakdownRow
                key={row.key}
                label={row.label}
                count={row.count}
                total={totalUsers}
              />
            ))
          )}
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Top Countries
          </CardTitle>
          <Globe2 className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-full" />
            </div>
          ) : topCountries.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Country data populates automatically as users sign in or open the
              app.
            </p>
          ) : (
            <>
              {topCountries.slice(0, 5).map((entry) => (
                <BreakdownRow
                  key={entry.countryCode}
                  label={
                    formatCountryName(entry.countryCode) ?? entry.countryCode
                  }
                  count={entry.count}
                  total={totalUsers}
                />
              ))}
              {unknownCountryCount > 0 ? (
                <p className="pt-1 text-[11px] text-muted-foreground">
                  {unknownCountryCount.toLocaleString()} legacy user
                  {unknownCountryCount === 1 ? "" : "s"} without region data yet
                </p>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
