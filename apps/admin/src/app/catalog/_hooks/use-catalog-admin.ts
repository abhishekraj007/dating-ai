"use client";

import { useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@dating-ai/backend/convex/_generated/api";
import type { Id } from "@dating-ai/backend/convex/_generated/dataModel";
import { toast } from "sonner";

export type CatalogTab = "coupleScene" | "virtualGift" | "storyScenario";

export type AdminCoupleSceneRow = {
  _id: Id<"coupleSceneCatalog">;
  slug: string;
  title: string;
  vibe: string;
  summary: string;
  setting: string;
  isPremium: boolean;
  imageKey?: string;
  imageUpdatedAt?: number;
  imageUrl?: string | null;
  sortOrder: number;
  isActive: boolean;
};

export type AdminVirtualGiftRow = {
  _id: Id<"virtualGiftCatalog">;
  slug: string;
  name: string;
  credits: number;
  bondXp: number;
  tagline: string;
  icon: string;
  includesVoiceNote: boolean;
  imageKey?: string;
  imageUpdatedAt?: number;
  imageUrl?: string | null;
  sortOrder: number;
  isActive: boolean;
};

export type AdminStoryScenarioRow = {
  _id: Id<"storyScenarioCatalog">;
  slug: string;
  title: string;
  vibe: string;
  summary: string;
  setting: string;
  isPremium: boolean;
  imageKey?: string;
  imageUpdatedAt?: number;
  imageUrl?: string | null;
  sortOrder: number;
  isActive: boolean;
};

async function compressImageToWebP(file: File): Promise<{
  blob: Blob;
  contentType: string;
  sizeBytes: number;
}> {
  if (typeof document === "undefined" || typeof createImageBitmap === "undefined") {
    return {
      blob: file,
      contentType: file.type || "image/jpeg",
      sizeBytes: file.size,
    };
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxWidth = 480;
    const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return {
        blob: file,
        contentType: file.type || "image/jpeg",
        sizeBytes: file.size,
      };
    }

    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const webpBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.8),
    );
    if (webpBlob && webpBlob.size > 0) {
      return {
        blob: webpBlob,
        contentType: "image/webp",
        sizeBytes: webpBlob.size,
      };
    }
  } catch {
    // Fallback to raw image upload when browser WebP canvas encoding is unavailable
  }

  return {
    blob: file,
    contentType: file.type || "image/jpeg",
    sizeBytes: file.size,
  };
}

export function useCatalogAdmin() {
  const { isAuthenticated } = useConvexAuth();
  const [isSeeding, setIsSeeding] = useState(false);

  const catalog = useQuery(
    api.features.ai.catalog.getAdminCatalog,
    isAuthenticated ? {} : "skip",
  );

  const generateUploadUrl = useMutation(
    api.features.ai.catalog.generateCatalogImageUploadUrl,
  );
  const seedDefaultMutation = useMutation(
    api.features.ai.catalog.seedDefaultCatalog,
  );
  const upsertCoupleSceneMutation = useMutation(
    api.features.ai.catalog.upsertCoupleScene,
  );
  const upsertVirtualGiftMutation = useMutation(
    api.features.ai.catalog.upsertVirtualGift,
  );
  const upsertStoryScenarioMutation = useMutation(
    api.features.ai.catalog.upsertStoryScenario,
  );
  const toggleActiveMutation = useMutation(
    api.features.ai.catalog.toggleCatalogItemActive,
  );
  const deleteItemMutation = useMutation(
    api.features.ai.catalog.deleteCatalogItem,
  );

  const uploadCatalogImage = async (
    file: File,
  ): Promise<{ imageKey: string; previewUrl: string; sizeKb: number }> => {
    const compressed = await compressImageToWebP(file);
    const uploadUrl = await generateUploadUrl({});
    const uploadRes = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": compressed.contentType },
      body: compressed.blob,
    });
    if (!uploadRes.ok) {
      throw new Error("Image upload failed");
    }
    const result = (await uploadRes.json()) as { storageId: string };
    return {
      imageKey: `convex:${result.storageId}`,
      previewUrl: URL.createObjectURL(compressed.blob),
      sizeKb: Math.max(1, Math.round(compressed.sizeBytes / 1024)),
    };
  };

  const seedDefaults = async () => {
    setIsSeeding(true);
    try {
      const res = await seedDefaultMutation({});
      toast.success(
        `Seeded ${res.insertedScenes} scenes, ${res.insertedGifts} gifts, ${res.insertedScenarios} dates`,
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to seed catalog",
      );
    } finally {
      setIsSeeding(false);
    }
  };

  const toggleActive = async (
    tab: CatalogTab,
    id: string,
    isActive: boolean,
  ) => {
    const table =
      tab === "coupleScene"
        ? "coupleSceneCatalog"
        : tab === "virtualGift"
          ? "virtualGiftCatalog"
          : "storyScenarioCatalog";
    try {
      await toggleActiveMutation({ table, id, isActive });
      toast.success(isActive ? "Enabled item" : "Hidden item");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  };

  const deleteItem = async (tab: CatalogTab, id: string) => {
    const table =
      tab === "coupleScene"
        ? "coupleSceneCatalog"
        : tab === "virtualGift"
          ? "virtualGiftCatalog"
          : "storyScenarioCatalog";
    try {
      await deleteItemMutation({ table, id });
      toast.success("Item deleted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Delete failed");
    }
  };

  return {
    catalog,
    isLoading: catalog === undefined,
    isSeeding,
    uploadCatalogImage,
    seedDefaults,
    upsertCoupleScene: upsertCoupleSceneMutation,
    upsertVirtualGift: upsertVirtualGiftMutation,
    upsertStoryScenario: upsertStoryScenarioMutation,
    toggleActive,
    deleteItem,
  };
}
