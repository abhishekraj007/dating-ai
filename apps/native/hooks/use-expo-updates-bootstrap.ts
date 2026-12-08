import { useEffect, useRef } from "react";
import { AppState, type AppStateStatus } from "react-native";
import * as Updates from "expo-updates";

const RATE_LIMIT_MS = 5 * 60 * 1000;
const IDLE_RELOAD_MS = 30 * 60 * 1000;
const LOG_PREFIX = "[FeelChat][ExpoUpdates]";

function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

export function useExpoUpdatesBootstrap() {
  const updates = Updates.useUpdates();
  const didLogLaunchRef = useRef(false);
  const lastCheckTimeRef = useRef(0);
  const backgroundedAtRef = useRef<number | null>(null);
  const isCheckingRef = useRef(false);
  const isFetchingRef = useRef(false);
  const isDownloadingRef = useRef(false);
  const isUpdatePendingRef = useRef(false);
  const isReloadingRef = useRef(false);

  const canUseExpoUpdates = !__DEV__ && Updates.isEnabled;

  const reloadPendingUpdate = () => {
    if (
      !canUseExpoUpdates ||
      !isUpdatePendingRef.current ||
      isReloadingRef.current
    ) {
      return;
    }

    isReloadingRef.current = true;
    console.log(LOG_PREFIX, "reloading pending update after background idle");

    void Updates.reloadAsync().catch((error: unknown) => {
      isReloadingRef.current = false;
      console.warn(LOG_PREFIX, "update reload failed", {
        message: getErrorMessage(error),
      });
    });
  };

  const downloadUpdate = () => {
    if (
      !canUseExpoUpdates ||
      isFetchingRef.current ||
      isDownloadingRef.current ||
      isUpdatePendingRef.current
    ) {
      return;
    }

    isFetchingRef.current = true;

    void Updates.fetchUpdateAsync()
      .then((result) => {
        if (result.isNew || result.isRollBackToEmbedded) {
          isUpdatePendingRef.current = true;
          console.log(
            LOG_PREFIX,
            "update downloaded silently; will apply on next cold start",
          );
          return;
        }

        console.log(LOG_PREFIX, "update fetch passed: no new update");
      })
      .catch((error: unknown) => {
        console.warn(LOG_PREFIX, "update fetch failed", {
          message: getErrorMessage(error),
        });
      })
      .finally(() => {
        isFetchingRef.current = false;
      });
  };

  const checkForUpdates = () => {
    if (
      !canUseExpoUpdates ||
      isCheckingRef.current ||
      isFetchingRef.current ||
      isDownloadingRef.current ||
      isUpdatePendingRef.current
    ) {
      if (!__DEV__ && !Updates.isEnabled) {
        console.warn(LOG_PREFIX, "update check failed: expo-updates disabled");
      }

      return;
    }

    const now = Date.now();

    if (now - lastCheckTimeRef.current < RATE_LIMIT_MS) {
      return;
    }

    lastCheckTimeRef.current = now;
    isCheckingRef.current = true;

    void Updates.checkForUpdateAsync()
      .then((result) => {
        if (result.isAvailable || result.isRollBackToEmbedded) {
          console.log(LOG_PREFIX, "update available");
          downloadUpdate();
          return;
        }

        console.log(LOG_PREFIX, "update check passed: no update available");
      })
      .catch((error: unknown) => {
        console.warn(LOG_PREFIX, "update check failed", {
          message: getErrorMessage(error),
        });
      })
      .finally(() => {
        isCheckingRef.current = false;
      });
  };

  useEffect(() => {
    if (didLogLaunchRef.current) {
      return;
    }

    didLogLaunchRef.current = true;
    console.log(LOG_PREFIX, "running update", {
      isEnabled: Updates.isEnabled,
      channel: Updates.channel,
      runtimeVersion: Updates.runtimeVersion,
      updateId: Updates.updateId,
    });
  }, []);

  useEffect(() => {
    isDownloadingRef.current = updates.isDownloading;

    if (updates.isUpdatePending) {
      isUpdatePendingRef.current = true;
    }
  }, [updates.isDownloading, updates.isUpdatePending]);

  useEffect(() => {
    checkForUpdates();
  }, []);

  useEffect(() => {
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === "background") {
        backgroundedAtRef.current = Date.now();
        return;
      }

      if (nextAppState === "active") {
        const backgroundedAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;

        if (
          backgroundedAt !== null &&
          isUpdatePendingRef.current &&
          Date.now() - backgroundedAt >= IDLE_RELOAD_MS
        ) {
          reloadPendingUpdate();
          return;
        }

        checkForUpdates();
      }
    };

    const subscription = AppState.addEventListener(
      "change",
      handleAppStateChange,
    );

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (updates.checkError) {
      console.warn(LOG_PREFIX, "update check failed", {
        message: getErrorMessage(updates.checkError),
      });
    }
  }, [updates.checkError]);

  useEffect(() => {
    if (updates.downloadError) {
      console.warn(LOG_PREFIX, "update download failed", {
        message: getErrorMessage(updates.downloadError),
      });
    }
  }, [updates.downloadError]);
}
