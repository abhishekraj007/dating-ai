"use client";

import { useEffect, useRef } from "react";
import { useConvexAuth, useMutation } from "convex/react";
import { api } from "@dating-ai/backend/convex/_generated/api";

function getBrowserCountryFallback(): string | undefined {
  if (typeof navigator === "undefined") return undefined;
  const language = navigator.language;
  if (!language) return undefined;

  const match = /-([A-Za-z]{2})\b/.exec(language);
  return match ? match[1].toUpperCase() : undefined;
}

function getBrowserTimezone(): string | undefined {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.trim().length > 0 ? tz.trim() : undefined;
  } catch {
    return undefined;
  }
}

export function useSyncClientContext() {
  const { isAuthenticated } = useConvexAuth();
  const syncClientContext = useMutation(api.user.syncClientContext);
  const hasSyncedRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) {
      hasSyncedRef.current = false;
      return;
    }

    if (hasSyncedRef.current) {
      return;
    }

    hasSyncedRef.current = true;
    let cancelled = false;

    const runSync = async () => {
      let countryCode: string | undefined;

      try {
        const response = await fetch("/api/client-geo", { cache: "no-store" });
        if (response.ok) {
          const payload = (await response.json()) as {
            countryCode?: string | null;
          };
          if (typeof payload.countryCode === "string" && payload.countryCode) {
            countryCode = payload.countryCode;
          }
        }
      } catch {
        // Ignore network errors for optional geo lookup.
      }

      if (!countryCode) {
        countryCode = getBrowserCountryFallback();
      }

      if (cancelled) return;

      await syncClientContext({
        platform: "web",
        countryCode,
        timezone: getBrowserTimezone(),
      });
    };

    void runSync().catch(() => {
      // Telemetry is best-effort and must never interrupt browsing.
    });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, syncClientContext]);
}
