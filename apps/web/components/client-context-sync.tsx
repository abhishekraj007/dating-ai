"use client";

import { useSyncClientContext } from "@/hooks/use-sync-client-context";

export function ClientContextSync() {
  useSyncClientContext();
  return null;
}
