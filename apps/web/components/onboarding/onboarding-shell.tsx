"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useConvexAuth } from "convex/react";
import { DISABLE_WEB_LOGIN } from "@/lib/web-payment";

export function OnboardingShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useConvexAuth();

  useEffect(() => {
    if (DISABLE_WEB_LOGIN || (!isLoading && !isAuthenticated)) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  if (DISABLE_WEB_LOGIN || isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background">
        <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-current border-r-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-svh bg-background text-foreground">{children}</div>
  );
}
