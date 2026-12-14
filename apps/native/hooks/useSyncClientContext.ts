import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import * as Localization from "expo-localization";
import { useConvexAuth, useMutation } from "convex/react";
import { api } from "@dating-ai/backend/convex/_generated/api";

function getClientPlatform(): "ios" | "android" | "web" {
  if (Platform.OS === "android") return "android";
  if (Platform.OS === "web") return "web";
  return "ios";
}

function getDeviceRegionAndTimezone() {
  let countryCode: string | undefined;
  let timezone: string | undefined;

  try {
    const region = Localization.getLocales()[0]?.regionCode;
    if (typeof region === "string" && region.trim().length > 0) {
      countryCode = region.trim().toUpperCase();
    }
  } catch {
    // Non-critical device telemetry
  }

  try {
    const tz = Localization.getCalendars()[0]?.timeZone;
    if (typeof tz === "string" && tz.trim().length > 0) {
      timezone = tz.trim();
    }
  } catch {
    // Non-critical device telemetry
  }

  return { countryCode, timezone };
}

export function useSyncClientContext(profileId?: string | null) {
  const { isAuthenticated } = useConvexAuth();
  const syncClientContext = useMutation(api.user.syncClientContext);
  const lastSyncedProfileIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !profileId) {
      lastSyncedProfileIdRef.current = null;
      return;
    }

    if (lastSyncedProfileIdRef.current === profileId) {
      return;
    }

    lastSyncedProfileIdRef.current = profileId;
    const { countryCode, timezone } = getDeviceRegionAndTimezone();

    void syncClientContext({
      platform: getClientPlatform(),
      countryCode,
      timezone,
    }).catch(() => {
      // Fail silently; telemetry must never block auth or app startup.
    });
  }, [isAuthenticated, profileId, syncClientContext]);
}
