import { v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "../../_generated/server";
import type { Id } from "../../_generated/dataModel";
import { r2 } from "../../uploads";
import { requireAdmin } from "../appConfig/guards";
import { COUPLE_SCENES, type CoupleScene } from "./coupleScenes";
import { VIRTUAL_GIFTS, type VirtualGift } from "./gifts";
import { STORY_SCENARIOS, type StoryScenario } from "./scenarios";

export type CatalogCoupleSceneItem = CoupleScene & {
  imageKey: string | null;
  imageUpdatedAt: number | null;
  imageUrl: string | null;
  imageCacheKey: string | null;
  sortOrder: number;
  isActive: boolean;
};

export type CatalogVirtualGiftItem = Omit<VirtualGift, "icon"> & {
  icon: string;
  imageKey: string | null;
  imageUpdatedAt: number | null;
  imageUrl: string | null;
  imageCacheKey: string | null;
  sortOrder: number;
  isActive: boolean;
};

export type CatalogStoryScenarioItem = StoryScenario & {
  imageKey: string | null;
  imageUpdatedAt: number | null;
  imageUrl: string | null;
  imageCacheKey: string | null;
  sortOrder: number;
  isActive: boolean;
};

function getCdnBaseUrl(): string {
  const cdnBaseUrl = process.env.CDN_BASE_URL?.trim();
  if (cdnBaseUrl) {
    return cdnBaseUrl.replace(/\/+$/, "");
  }
  const customDomain = process.env.CUSTOM_DOMAIN?.trim();
  if (!customDomain) return "";
  if (
    customDomain.startsWith("http://") ||
    customDomain.startsWith("https://")
  ) {
    return customDomain.replace(/\/+$/, "");
  }
  return `https://${customDomain.replace(/^\/+/, "").replace(/\/+$/, "")}`;
}

export function buildImageCacheKey(
  imageKey: string | undefined | null,
  imageUpdatedAt: number | undefined | null,
): string | null {
  if (!imageKey) return null;
  return `${imageKey}@${imageUpdatedAt ?? 0}`;
}

export async function resolveCatalogImageUrl(
  ctx: QueryCtx | MutationCtx,
  imageKey: string | undefined,
  imageUpdatedAt?: number,
): Promise<string | null> {
  if (!imageKey) return null;
  try {
    if (imageKey.startsWith("convex:")) {
      const storageId = imageKey.slice(7) as Id<"_storage">;
      return await ctx.storage.getUrl(storageId);
    }
    const cdnBase = getCdnBaseUrl();
    if (cdnBase) {
      const cleanKey = imageKey.replace(/^\/+/, "");
      const version = imageUpdatedAt ?? 0;
      return `${cdnBase}/cdn-cgi/image/width=480,quality=80,fit=scale-down,format=webp/${cleanKey}?v=${version}`;
    }
    return await r2.getUrl(imageKey);
  } catch (error) {
    console.warn("Failed to resolve catalog image URL:", imageKey, error);
    return null;
  }
}

async function cleanupReplacedStorageKey(
  ctx: MutationCtx,
  oldKey: string | undefined,
  newKey: string | undefined,
) {
  if (!oldKey || oldKey === newKey) return;
  if (oldKey.startsWith("convex:")) {
    try {
      await ctx.storage.delete(oldKey.slice(7) as Id<"_storage">);
    } catch (error) {
      console.warn("Failed to delete old catalog image:", oldKey, error);
    }
  }
}

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export async function listActiveCoupleScenes(
  ctx: QueryCtx | MutationCtx,
): Promise<CatalogCoupleSceneItem[]> {
  const allRows = await ctx.db.query("coupleSceneCatalog").collect();
  if (allRows.length === 0) {
    return COUPLE_SCENES.map((scene, index) => ({
      ...scene,
      imageKey: null,
      imageUpdatedAt: null,
      imageUrl: null,
      imageCacheKey: null,
      sortOrder: index,
      isActive: true,
    }));
  }

  const activeRows = allRows
    .filter((row) => row.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return await Promise.all(
    activeRows.map(async (row) => ({
      id: row.slug,
      title: row.title,
      vibe: row.vibe,
      summary: row.summary,
      setting: row.setting,
      isPremium: row.isPremium,
      imageKey: row.imageKey ?? null,
      imageUpdatedAt: row.imageUpdatedAt ?? null,
      imageUrl: await resolveCatalogImageUrl(
        ctx,
        row.imageKey,
        row.imageUpdatedAt,
      ),
      imageCacheKey: buildImageCacheKey(row.imageKey, row.imageUpdatedAt),
      sortOrder: row.sortOrder,
      isActive: row.isActive,
    })),
  );
}

export async function resolveCoupleSceneBySlug(
  ctx: QueryCtx | MutationCtx,
  slug: string,
): Promise<(CatalogCoupleSceneItem & { isActive: boolean }) | null> {
  const row = await ctx.db
    .query("coupleSceneCatalog")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();

  if (row) {
    return {
      id: row.slug,
      title: row.title,
      vibe: row.vibe,
      summary: row.summary,
      setting: row.setting,
      isPremium: row.isPremium,
      imageKey: row.imageKey ?? null,
      imageUpdatedAt: row.imageUpdatedAt ?? null,
      imageUrl: await resolveCatalogImageUrl(
        ctx,
        row.imageKey,
        row.imageUpdatedAt,
      ),
      imageCacheKey: buildImageCacheKey(row.imageKey, row.imageUpdatedAt),
      sortOrder: row.sortOrder,
      isActive: row.isActive,
    };
  }

  const countCheck = await ctx.db.query("coupleSceneCatalog").take(1);
  if (countCheck.length > 0) {
    return null;
  }

  const fallbackIndex = COUPLE_SCENES.findIndex((s) => s.id === slug);
  if (fallbackIndex === -1) return null;
  const fallback = COUPLE_SCENES[fallbackIndex]!;
  return {
    ...fallback,
    imageKey: null,
    imageUpdatedAt: null,
    imageUrl: null,
    imageCacheKey: null,
    sortOrder: fallbackIndex,
    isActive: true,
  };
}

export async function listActiveVirtualGifts(
  ctx: QueryCtx | MutationCtx,
): Promise<CatalogVirtualGiftItem[]> {
  const allRows = await ctx.db.query("virtualGiftCatalog").collect();
  if (allRows.length === 0) {
    return VIRTUAL_GIFTS.map((gift, index) => ({
      ...gift,
      imageKey: null,
      imageUpdatedAt: null,
      imageUrl: null,
      imageCacheKey: null,
      sortOrder: index,
      isActive: true,
    }));
  }

  const activeRows = allRows
    .filter((row) => row.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return await Promise.all(
    activeRows.map(async (row) => ({
      id: row.slug,
      name: row.name,
      credits: row.credits,
      bondXp: row.bondXp,
      tagline: row.tagline,
      icon: row.icon,
      includesVoiceNote: row.includesVoiceNote,
      imageKey: row.imageKey ?? null,
      imageUpdatedAt: row.imageUpdatedAt ?? null,
      imageUrl: await resolveCatalogImageUrl(
        ctx,
        row.imageKey,
        row.imageUpdatedAt,
      ),
      imageCacheKey: buildImageCacheKey(row.imageKey, row.imageUpdatedAt),
      sortOrder: row.sortOrder,
      isActive: row.isActive,
    })),
  );
}

export async function resolveVirtualGiftBySlug(
  ctx: QueryCtx | MutationCtx,
  slug: string,
): Promise<(CatalogVirtualGiftItem & { isActive: boolean }) | null> {
  const row = await ctx.db
    .query("virtualGiftCatalog")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();

  if (row) {
    return {
      id: row.slug,
      name: row.name,
      credits: row.credits,
      bondXp: row.bondXp,
      tagline: row.tagline,
      icon: row.icon,
      includesVoiceNote: row.includesVoiceNote,
      imageKey: row.imageKey ?? null,
      imageUpdatedAt: row.imageUpdatedAt ?? null,
      imageUrl: await resolveCatalogImageUrl(
        ctx,
        row.imageKey,
        row.imageUpdatedAt,
      ),
      imageCacheKey: buildImageCacheKey(row.imageKey, row.imageUpdatedAt),
      sortOrder: row.sortOrder,
      isActive: row.isActive,
    };
  }

  const countCheck = await ctx.db.query("virtualGiftCatalog").take(1);
  if (countCheck.length > 0) {
    return null;
  }

  const fallbackIndex = VIRTUAL_GIFTS.findIndex((g) => g.id === slug);
  if (fallbackIndex === -1) return null;
  const fallback = VIRTUAL_GIFTS[fallbackIndex]!;
  return {
    ...fallback,
    imageKey: null,
    imageUpdatedAt: null,
    imageUrl: null,
    imageCacheKey: null,
    sortOrder: fallbackIndex,
    isActive: true,
  };
}

export async function listActiveStoryScenarios(
  ctx: QueryCtx | MutationCtx,
): Promise<CatalogStoryScenarioItem[]> {
  const allRows = await ctx.db.query("storyScenarioCatalog").collect();
  if (allRows.length === 0) {
    return STORY_SCENARIOS.map((scenario, index) => ({
      ...scenario,
      imageKey: null,
      imageUpdatedAt: null,
      imageUrl: null,
      imageCacheKey: null,
      sortOrder: index,
      isActive: true,
    }));
  }

  const activeRows = allRows
    .filter((row) => row.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return await Promise.all(
    activeRows.map(async (row) => ({
      id: row.slug,
      title: row.title,
      vibe: row.vibe,
      summary: row.summary,
      setting: row.setting,
      isPremium: row.isPremium,
      imageKey: row.imageKey ?? null,
      imageUpdatedAt: row.imageUpdatedAt ?? null,
      imageUrl: await resolveCatalogImageUrl(
        ctx,
        row.imageKey,
        row.imageUpdatedAt,
      ),
      imageCacheKey: buildImageCacheKey(row.imageKey, row.imageUpdatedAt),
      sortOrder: row.sortOrder,
      isActive: row.isActive,
    })),
  );
}

export async function resolveStoryScenarioBySlug(
  ctx: QueryCtx | MutationCtx,
  slug: string,
): Promise<(CatalogStoryScenarioItem & { isActive: boolean }) | null> {
  const row = await ctx.db
    .query("storyScenarioCatalog")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();

  if (row) {
    return {
      id: row.slug,
      title: row.title,
      vibe: row.vibe,
      summary: row.summary,
      setting: row.setting,
      isPremium: row.isPremium,
      imageKey: row.imageKey ?? null,
      imageUpdatedAt: row.imageUpdatedAt ?? null,
      imageUrl: await resolveCatalogImageUrl(
        ctx,
        row.imageKey,
        row.imageUpdatedAt,
      ),
      imageCacheKey: buildImageCacheKey(row.imageKey, row.imageUpdatedAt),
      sortOrder: row.sortOrder,
      isActive: row.isActive,
    };
  }

  const countCheck = await ctx.db.query("storyScenarioCatalog").take(1);
  if (countCheck.length > 0) {
    return null;
  }

  const fallbackIndex = STORY_SCENARIOS.findIndex((s) => s.id === slug);
  if (fallbackIndex === -1) return null;
  const fallback = STORY_SCENARIOS[fallbackIndex]!;
  return {
    ...fallback,
    imageKey: null,
    imageUpdatedAt: null,
    imageUrl: null,
    imageCacheKey: null,
    sortOrder: fallbackIndex,
    isActive: true,
  };
}

export const getPublicCatalog = query({
  args: {},
  handler: async (ctx) => {
    const [coupleScenes, virtualGifts, storyScenarios] = await Promise.all([
      listActiveCoupleScenes(ctx),
      listActiveVirtualGifts(ctx),
      listActiveStoryScenarios(ctx),
    ]);

    const timestamps = [
      ...coupleScenes.map((s) => s.imageUpdatedAt ?? 0),
      ...virtualGifts.map((g) => g.imageUpdatedAt ?? 0),
      ...storyScenarios.map((s) => s.imageUpdatedAt ?? 0),
    ];

    const rawMax = timestamps.length > 0 ? Math.max(...timestamps) : 0;

    return {
      version: rawMax,
      coupleScenes,
      virtualGifts,
      storyScenarios,
    };
  },
});

export const getCatalogSnapshotInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const [coupleScenes, virtualGifts, storyScenarios] = await Promise.all([
      listActiveCoupleScenes(ctx),
      listActiveVirtualGifts(ctx),
      listActiveStoryScenarios(ctx),
    ]);

    return {
      coupleScenes,
      virtualGifts,
      storyScenarios,
    };
  },
});

async function seedDefaultCatalogHelper(ctx: MutationCtx) {
  const now = Date.now();
  let insertedScenes = 0;
  let insertedGifts = 0;
  let insertedScenarios = 0;

  for (let i = 0; i < COUPLE_SCENES.length; i++) {
    const scene = COUPLE_SCENES[i]!;
    const existing = await ctx.db
      .query("coupleSceneCatalog")
      .withIndex("by_slug", (q) => q.eq("slug", scene.id))
      .unique();
    if (!existing) {
      await ctx.db.insert("coupleSceneCatalog", {
        slug: scene.id,
        title: scene.title,
        vibe: scene.vibe,
        summary: scene.summary,
        setting: scene.setting,
        isPremium: scene.isPremium,
        sortOrder: i,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      insertedScenes += 1;
    }
  }

  for (let i = 0; i < VIRTUAL_GIFTS.length; i++) {
    const gift = VIRTUAL_GIFTS[i]!;
    const existing = await ctx.db
      .query("virtualGiftCatalog")
      .withIndex("by_slug", (q) => q.eq("slug", gift.id))
      .unique();
    if (!existing) {
      await ctx.db.insert("virtualGiftCatalog", {
        slug: gift.id,
        name: gift.name,
        credits: gift.credits,
        bondXp: gift.bondXp,
        tagline: gift.tagline,
        icon: gift.icon,
        includesVoiceNote: gift.includesVoiceNote,
        sortOrder: i,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      insertedGifts += 1;
    }
  }

  for (let i = 0; i < STORY_SCENARIOS.length; i++) {
    const scenario = STORY_SCENARIOS[i]!;
    const existing = await ctx.db
      .query("storyScenarioCatalog")
      .withIndex("by_slug", (q) => q.eq("slug", scenario.id))
      .unique();
    if (!existing) {
      await ctx.db.insert("storyScenarioCatalog", {
        slug: scenario.id,
        title: scenario.title,
        vibe: scenario.vibe,
        summary: scenario.summary,
        setting: scenario.setting,
        isPremium: scenario.isPremium,
        sortOrder: i,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      insertedScenarios += 1;
    }
  }

  return {
    insertedScenes,
    insertedGifts,
    insertedScenarios,
  };
}

export const seedDefaultCatalogInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    return await seedDefaultCatalogHelper(ctx);
  },
});

export const generateCatalogImageUploadUrlInternal = internalMutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const attachCatalogImageBySlugInternal = internalMutation({
  args: {
    table: v.union(
      v.literal("coupleSceneCatalog"),
      v.literal("virtualGiftCatalog"),
      v.literal("storyScenarioCatalog"),
    ),
    slug: v.string(),
    storageId: v.id("_storage"),
    overwrite: v.optional(v.boolean()),
  },
  returns: v.boolean(),
  handler: async (ctx, { table, slug, storageId, overwrite }) => {
    const newImageKey = `convex:${storageId}`;
    const now = Date.now();

    if (table === "coupleSceneCatalog") {
      const doc = await ctx.db
        .query("coupleSceneCatalog")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique();
      if (!doc || (!overwrite && doc.imageKey)) {
        await ctx.storage.delete(storageId);
        return false;
      }
      await cleanupReplacedStorageKey(ctx, doc.imageKey, newImageKey);
      await ctx.db.patch(doc._id, {
        imageKey: newImageKey,
        imageUpdatedAt: now,
        updatedAt: now,
      });
      return true;
    }

    if (table === "virtualGiftCatalog") {
      const doc = await ctx.db
        .query("virtualGiftCatalog")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique();
      if (!doc || (!overwrite && doc.imageKey)) {
        await ctx.storage.delete(storageId);
        return false;
      }
      await cleanupReplacedStorageKey(ctx, doc.imageKey, newImageKey);
      await ctx.db.patch(doc._id, {
        imageKey: newImageKey,
        imageUpdatedAt: now,
        updatedAt: now,
      });
      return true;
    }

    const doc = await ctx.db
      .query("storyScenarioCatalog")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!doc || (!overwrite && doc.imageKey)) {
      await ctx.storage.delete(storageId);
      return false;
    }
    await cleanupReplacedStorageKey(ctx, doc.imageKey, newImageKey);
    await ctx.db.patch(doc._id, {
      imageKey: newImageKey,
      imageUpdatedAt: now,
      updatedAt: now,
    });
    return true;
  },
});

export const getAdminCatalog = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const [scenesRaw, giftsRaw, scenariosRaw] = await Promise.all([
      ctx.db.query("coupleSceneCatalog").collect(),
      ctx.db.query("virtualGiftCatalog").collect(),
      ctx.db.query("storyScenarioCatalog").collect(),
    ]);

    const coupleScenes = await Promise.all(
      scenesRaw
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(async (row) => ({
          ...row,
          imageUrl: await resolveCatalogImageUrl(
            ctx,
            row.imageKey,
            row.imageUpdatedAt,
          ),
        })),
    );

    const virtualGifts = await Promise.all(
      giftsRaw
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(async (row) => ({
          ...row,
          imageUrl: await resolveCatalogImageUrl(
            ctx,
            row.imageKey,
            row.imageUpdatedAt,
          ),
        })),
    );

    const storyScenarios = await Promise.all(
      scenariosRaw
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(async (row) => ({
          ...row,
          imageUrl: await resolveCatalogImageUrl(
            ctx,
            row.imageKey,
            row.imageUpdatedAt,
          ),
        })),
    );

    return {
      coupleScenes,
      virtualGifts,
      storyScenarios,
      seeded: {
        coupleScenes: coupleScenes.length > 0,
        virtualGifts: virtualGifts.length > 0,
        storyScenarios: storyScenarios.length > 0,
      },
    };
  },
});

export const generateCatalogImageUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const seedDefaultCatalog = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await seedDefaultCatalogHelper(ctx);
  },
});

export const upsertCoupleScene = mutation({
  args: {
    id: v.optional(v.id("coupleSceneCatalog")),
    slug: v.string(),
    title: v.string(),
    vibe: v.string(),
    summary: v.string(),
    setting: v.string(),
    isPremium: v.boolean(),
    imageKey: v.optional(v.union(v.string(), v.null())),
    sortOrder: v.number(),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const now = Date.now();
    const cleanSlug = normalizeSlug(args.slug || args.title);
    if (!cleanSlug) throw new Error("Slug is required");
    if (!args.title.trim()) throw new Error("Title is required");
    if (!args.setting.trim()) throw new Error("Prompt setting is required");

    const nextImageKey =
      args.imageKey === null
        ? undefined
        : args.imageKey !== undefined
          ? args.imageKey.trim() || undefined
          : undefined;

    if (args.id) {
      const existing = await ctx.db.get(args.id);
      if (!existing) throw new Error("Couple scene not found");

      const imageChanged =
        args.imageKey !== undefined && existing.imageKey !== nextImageKey;
      if (imageChanged) {
        await cleanupReplacedStorageKey(ctx, existing.imageKey, nextImageKey);
      }

      await ctx.db.patch(args.id, {
        title: args.title.trim(),
        vibe: args.vibe.trim() || "Cozy",
        summary: args.summary.trim(),
        setting: args.setting.trim(),
        isPremium: args.isPremium,
        sortOrder: args.sortOrder,
        isActive: args.isActive,
        updatedAt: now,
        ...(args.imageKey !== undefined
          ? {
              imageKey: nextImageKey,
              ...(imageChanged ? { imageUpdatedAt: now } : {}),
            }
          : {}),
      });
      return args.id;
    }

    const dup = await ctx.db
      .query("coupleSceneCatalog")
      .withIndex("by_slug", (q) => q.eq("slug", cleanSlug))
      .unique();
    if (dup) {
      throw new Error(`Slug "${cleanSlug}" already exists`);
    }

    return await ctx.db.insert("coupleSceneCatalog", {
      slug: cleanSlug,
      title: args.title.trim(),
      vibe: args.vibe.trim() || "Cozy",
      summary: args.summary.trim(),
      setting: args.setting.trim(),
      isPremium: args.isPremium,
      imageKey: nextImageKey,
      ...(nextImageKey ? { imageUpdatedAt: now } : {}),
      sortOrder: args.sortOrder,
      isActive: args.isActive,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const upsertVirtualGift = mutation({
  args: {
    id: v.optional(v.id("virtualGiftCatalog")),
    slug: v.string(),
    name: v.string(),
    credits: v.number(),
    bondXp: v.number(),
    tagline: v.string(),
    icon: v.string(),
    includesVoiceNote: v.boolean(),
    imageKey: v.optional(v.union(v.string(), v.null())),
    sortOrder: v.number(),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const now = Date.now();
    const cleanSlug = normalizeSlug(args.slug || args.name);
    if (!cleanSlug) throw new Error("Slug is required");
    if (!args.name.trim()) throw new Error("Name is required");
    if (!Number.isFinite(args.credits) || args.credits < 1) {
      throw new Error("Credits must be at least 1");
    }
    if (!Number.isFinite(args.bondXp) || args.bondXp < 0) {
      throw new Error("Bond XP must be 0 or greater");
    }

    const nextImageKey =
      args.imageKey === null
        ? undefined
        : args.imageKey !== undefined
          ? args.imageKey.trim() || undefined
          : undefined;

    if (args.id) {
      const existing = await ctx.db.get(args.id);
      if (!existing) throw new Error("Virtual gift not found");

      const imageChanged =
        args.imageKey !== undefined && existing.imageKey !== nextImageKey;
      if (imageChanged) {
        await cleanupReplacedStorageKey(ctx, existing.imageKey, nextImageKey);
      }

      await ctx.db.patch(args.id, {
        name: args.name.trim(),
        credits: Math.round(args.credits),
        bondXp: Math.round(args.bondXp),
        tagline: args.tagline.trim(),
        icon: args.icon.trim() || "coffee",
        includesVoiceNote: args.includesVoiceNote,
        sortOrder: args.sortOrder,
        isActive: args.isActive,
        updatedAt: now,
        ...(args.imageKey !== undefined
          ? {
              imageKey: nextImageKey,
              ...(imageChanged ? { imageUpdatedAt: now } : {}),
            }
          : {}),
      });
      return args.id;
    }

    const dup = await ctx.db
      .query("virtualGiftCatalog")
      .withIndex("by_slug", (q) => q.eq("slug", cleanSlug))
      .unique();
    if (dup) {
      throw new Error(`Slug "${cleanSlug}" already exists`);
    }

    return await ctx.db.insert("virtualGiftCatalog", {
      slug: cleanSlug,
      name: args.name.trim(),
      credits: Math.round(args.credits),
      bondXp: Math.round(args.bondXp),
      tagline: args.tagline.trim(),
      icon: args.icon.trim() || "coffee",
      includesVoiceNote: args.includesVoiceNote,
      imageKey: nextImageKey,
      ...(nextImageKey ? { imageUpdatedAt: now } : {}),
      sortOrder: args.sortOrder,
      isActive: args.isActive,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const upsertStoryScenario = mutation({
  args: {
    id: v.optional(v.id("storyScenarioCatalog")),
    slug: v.string(),
    title: v.string(),
    vibe: v.string(),
    summary: v.string(),
    setting: v.string(),
    isPremium: v.boolean(),
    imageKey: v.optional(v.union(v.string(), v.null())),
    sortOrder: v.number(),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const now = Date.now();
    const cleanSlug = normalizeSlug(args.slug || args.title);
    if (!cleanSlug) throw new Error("Slug is required");
    if (!args.title.trim()) throw new Error("Title is required");
    if (!args.setting.trim()) throw new Error("Scene setting prompt is required");

    const nextImageKey =
      args.imageKey === null
        ? undefined
        : args.imageKey !== undefined
          ? args.imageKey.trim() || undefined
          : undefined;

    if (args.id) {
      const existing = await ctx.db.get(args.id);
      if (!existing) throw new Error("Story scenario not found");

      const imageChanged =
        args.imageKey !== undefined && existing.imageKey !== nextImageKey;
      if (imageChanged) {
        await cleanupReplacedStorageKey(ctx, existing.imageKey, nextImageKey);
      }

      await ctx.db.patch(args.id, {
        title: args.title.trim(),
        vibe: args.vibe.trim() || "Romance",
        summary: args.summary.trim(),
        setting: args.setting.trim(),
        isPremium: args.isPremium,
        sortOrder: args.sortOrder,
        isActive: args.isActive,
        updatedAt: now,
        ...(args.imageKey !== undefined
          ? {
              imageKey: nextImageKey,
              ...(imageChanged ? { imageUpdatedAt: now } : {}),
            }
          : {}),
      });
      return args.id;
    }

    const dup = await ctx.db
      .query("storyScenarioCatalog")
      .withIndex("by_slug", (q) => q.eq("slug", cleanSlug))
      .unique();
    if (dup) {
      throw new Error(`Slug "${cleanSlug}" already exists`);
    }

    return await ctx.db.insert("storyScenarioCatalog", {
      slug: cleanSlug,
      title: args.title.trim(),
      vibe: args.vibe.trim() || "Romance",
      summary: args.summary.trim(),
      setting: args.setting.trim(),
      isPremium: args.isPremium,
      imageKey: nextImageKey,
      ...(nextImageKey ? { imageUpdatedAt: now } : {}),
      sortOrder: args.sortOrder,
      isActive: args.isActive,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const toggleCatalogItemActive = mutation({
  args: {
    table: v.union(
      v.literal("coupleSceneCatalog"),
      v.literal("virtualGiftCatalog"),
      v.literal("storyScenarioCatalog"),
    ),
    id: v.string(),
    isActive: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, { table, id, isActive }) => {
    await requireAdmin(ctx);
    if (table === "coupleSceneCatalog") {
      await ctx.db.patch(id as Id<"coupleSceneCatalog">, {
        isActive,
        updatedAt: Date.now(),
      });
    } else if (table === "virtualGiftCatalog") {
      await ctx.db.patch(id as Id<"virtualGiftCatalog">, {
        isActive,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.patch(id as Id<"storyScenarioCatalog">, {
        isActive,
        updatedAt: Date.now(),
      });
    }
    return null;
  },
});

export const deleteCatalogItem = mutation({
  args: {
    table: v.union(
      v.literal("coupleSceneCatalog"),
      v.literal("virtualGiftCatalog"),
      v.literal("storyScenarioCatalog"),
    ),
    id: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { table, id }) => {
    await requireAdmin(ctx);
    if (table === "coupleSceneCatalog") {
      const typedId = id as Id<"coupleSceneCatalog">;
      const doc = await ctx.db.get(typedId);
      if (doc) {
        await cleanupReplacedStorageKey(ctx, doc.imageKey, undefined);
        await ctx.db.delete(typedId);
      }
    } else if (table === "virtualGiftCatalog") {
      const typedId = id as Id<"virtualGiftCatalog">;
      const doc = await ctx.db.get(typedId);
      if (doc) {
        await cleanupReplacedStorageKey(ctx, doc.imageKey, undefined);
        await ctx.db.delete(typedId);
      }
    } else {
      const typedId = id as Id<"storyScenarioCatalog">;
      const doc = await ctx.db.get(typedId);
      if (doc) {
        await cleanupReplacedStorageKey(ctx, doc.imageKey, undefined);
        await ctx.db.delete(typedId);
      }
    }
    return null;
  },
});
