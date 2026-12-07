import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { api } from "@dating-ai/backend";
import { useQuery } from "convex-helpers/react/cache";

const CATALOG_CACHE_KEY = "@feelchat/catalog-cache-v1";
const prefetchedUrls = new Set<string>();

export interface CachedCatalogData {
  version: number;
  coupleScenes: Array<{
    id: string;
    title: string;
    vibe: string;
    summary: string;
    setting: string;
    isPremium: boolean;
    imageUrl?: string | null;
    imageCacheKey?: string | null;
  }>;
  virtualGifts: Array<{
    id: string;
    name: string;
    credits: number;
    bondXp: number;
    tagline: string;
    icon: string;
    includesVoiceNote: boolean;
    imageUrl?: string | null;
    imageCacheKey?: string | null;
  }>;
  storyScenarios: Array<{
    id: string;
    title: string;
    vibe: string;
    summary: string;
    setting: string;
    isPremium: boolean;
    imageUrl?: string | null;
    imageCacheKey?: string | null;
  }>;
}

export function useCatalogCache(options?: { prefetch?: boolean }) {
  const shouldPrefetch = options?.prefetch ?? true;
  const liveCatalog = useQuery(api.features.ai.catalog.getPublicCatalog, {});
  const [cachedCatalog, setCachedCatalog] = useState<CachedCatalogData | null>(
    null,
  );

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(CATALOG_CACHE_KEY)
      .then((raw) => {
        if (!mounted || !raw) return;
        const parsed = JSON.parse(raw) as CachedCatalogData;
        if (parsed && Array.isArray(parsed.coupleScenes)) {
          setCachedCatalog(parsed);
        }
      })
      .catch(() => {
        // Ignore corrupt local cache
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!liveCatalog) return;
    setCachedCatalog(liveCatalog);
    void AsyncStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(liveCatalog)).catch(
      () => {},
    );
  }, [liveCatalog]);

  const effectiveCatalog = liveCatalog ?? cachedCatalog;

  useEffect(() => {
    if (!shouldPrefetch || !effectiveCatalog) return;

    const urls: string[] = [];
    for (const item of [
      ...effectiveCatalog.coupleScenes,
      ...effectiveCatalog.virtualGifts,
      ...effectiveCatalog.storyScenarios,
    ]) {
      const url = item.imageUrl;
      if (url && !prefetchedUrls.has(url)) {
        prefetchedUrls.add(url);
        urls.push(url);
      }
    }

    if (urls.length > 0) {
      void Image.prefetch(urls, "memory-disk").catch(() => {});
    }
  }, [effectiveCatalog, shouldPrefetch]);

  return {
    catalog: effectiveCatalog,
    isHydrated: Boolean(effectiveCatalog),
  };
}
