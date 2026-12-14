import { mutation, query, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import * as Users from "./model/user";
import { requireAdmin } from "./features/appConfig/guards";

export const fetchUserAndProfile = query({
  handler: async (ctx) => {
    return await Users.getUserAndProfile(ctx);
  },
});

/**
 * Mark onboarding as complete for the authenticated user
 */
export const markOnboardingComplete = mutation({
  args: {},
  returns: v.object({ success: v.boolean() }),
  handler: async (ctx) => {
    const { profile } = await Users.getUserAndProfileOrThrow(ctx);

    await ctx.db.patch(profile._id, {
      hasCompletedOnboarding: true,
    });

    return { success: true };
  },
});

const clientPlatformValidator = v.union(
  v.literal("ios"),
  v.literal("android"),
  v.literal("web"),
);

const premiumGrantedByValidator = v.union(
  v.literal("manual"),
  v.literal("subscription"),
  v.literal("lifetime"),
);

const INVALID_COUNTRY_CODES = new Set(["XX", "T1"]);

function normalizeCountryCode(value?: string): string | undefined {
  if (!value) return undefined;
  const code = value.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || INVALID_COUNTRY_CODES.has(code)) {
    return undefined;
  }
  return code;
}

function normalizeTimezone(value?: string): string | undefined {
  if (!value) return undefined;
  const tz = value.trim();
  if (tz.length === 0 || tz.length > 64 || !/^[A-Za-z0-9_/+.-]+$/.test(tz)) {
    return undefined;
  }
  return tz;
}

const adminUserListItemValidator = v.object({
  _id: v.id("profile"),
  _creationTime: v.number(),
  email: v.string(),
  name: v.optional(v.string()),
  credits: v.number(),
  isAdmin: v.boolean(),
  isPremium: v.boolean(),
  premiumGrantedBy: v.optional(premiumGrantedByValidator),
  hasCompletedOnboarding: v.boolean(),
  signupPlatform: v.optional(clientPlatformValidator),
  lastPlatform: v.optional(clientPlatformValidator),
  countryCode: v.optional(v.string()),
  timezone: v.optional(v.string()),
});

function toAdminUserListItem(profile: Doc<"profile">) {
  return {
    _id: profile._id,
    _creationTime: profile._creationTime,
    email: profile.email,
    ...(profile.name ? { name: profile.name } : {}),
    credits: profile.credits ?? 0,
    isAdmin: profile.isAdmin === true,
    isPremium: profile.isPremium === true,
    ...(profile.premiumGrantedBy
      ? { premiumGrantedBy: profile.premiumGrantedBy }
      : {}),
    hasCompletedOnboarding: profile.hasCompletedOnboarding === true,
    ...(profile.signupPlatform
      ? { signupPlatform: profile.signupPlatform }
      : {}),
    ...(profile.lastPlatform ? { lastPlatform: profile.lastPlatform } : {}),
    ...(profile.countryCode ? { countryCode: profile.countryCode } : {}),
    ...(profile.timezone ? { timezone: profile.timezone } : {}),
  };
}

/**
 * Record client platform and approximate region/timezone on the user's profile.
 * Backwards-compatible and safe to call on every authenticated session start.
 */
export const syncClientContext = mutation({
  args: {
    platform: clientPlatformValidator,
    countryCode: v.optional(v.string()),
    timezone: v.optional(v.string()),
  },
  returns: v.object({ updated: v.boolean() }),
  handler: async (ctx, args) => {
    const userData = await Users.getUserAndProfile(ctx);
    const profile = userData?.profile;
    if (!profile) {
      return { updated: false };
    }

    const normalizedCountry = normalizeCountryCode(args.countryCode);
    const normalizedTimezone = normalizeTimezone(args.timezone);

    const patch: {
      signupPlatform?: "ios" | "android" | "web";
      lastPlatform?: "ios" | "android" | "web";
      countryCode?: string;
      timezone?: string;
    } = {};

    if (!profile.signupPlatform) {
      patch.signupPlatform = args.platform;
    }
    if (profile.lastPlatform !== args.platform) {
      patch.lastPlatform = args.platform;
    }
    if (normalizedCountry && profile.countryCode !== normalizedCountry) {
      patch.countryCode = normalizedCountry;
    }
    if (normalizedTimezone && profile.timezone !== normalizedTimezone) {
      patch.timezone = normalizedTimezone;
    }

    if (Object.keys(patch).length === 0) {
      return { updated: false };
    }

    await ctx.db.patch(profile._id, patch);
    return { updated: true };
  },
});

async function findProfileByEmail(ctx: QueryCtx, email: string) {
  const exactEmail = email.trim();
  const normalizedEmail = exactEmail.toLowerCase();

  return (
    (await ctx.db
      .query("profile")
      .withIndex("by_email", (q) => q.eq("email", exactEmail))
      .unique()) ??
    (normalizedEmail !== exactEmail
      ? await ctx.db
          .query("profile")
          .withIndex("by_email", (q) => q.eq("email", normalizedEmail))
          .unique()
      : null)
  );
}

/**
 * Admin: list app users (profiles) with optional name/email search.
 */
export const adminListUsers = query({
  args: {
    search: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  returns: v.object({
    users: v.array(adminUserListItemValidator),
    hasMore: v.boolean(),
  }),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const limit = Math.max(1, Math.min(args.limit ?? 40, 200));
    const search = args.search?.trim();
    const normalizedSearch = search?.toLowerCase();

    if (search?.includes("@")) {
      const exactMatch = await findProfileByEmail(ctx, search);
      if (exactMatch) {
        return {
          users: [toAdminUserListItem(exactMatch)],
          hasMore: false,
        };
      }
    }

    const hasSearch = Boolean(normalizedSearch);
    const scanLimit = Math.max(limit * (hasSearch ? 8 : 2), 80);
    const profiles = await ctx.db.query("profile").order("desc").take(scanLimit);

    const filteredProfiles = normalizedSearch
      ? profiles.filter((profile) => {
          const haystack = `${profile.email} ${profile.name ?? ""}`.toLowerCase();
          return haystack.includes(normalizedSearch);
        })
      : profiles;

    const page = filteredProfiles.slice(0, limit);

    return {
      users: page.map(toAdminUserListItem),
      hasMore:
        filteredProfiles.length > limit || profiles.length === scanLimit,
    };
  },
});

/**
 * Admin: aggregate registered user counts across all profiles.
 */
export const adminUserStats = query({
  args: {},
  returns: v.object({
    totalUsers: v.number(),
    premiumUsers: v.number(),
    adminUsers: v.number(),
    onboardedUsers: v.number(),
    newUsersLast7Days: v.number(),
    platformBreakdown: v.object({
      ios: v.number(),
      android: v.number(),
      web: v.number(),
      unknown: v.number(),
    }),
    topCountries: v.array(
      v.object({
        countryCode: v.string(),
        count: v.number(),
      }),
    ),
    unknownCountryCount: v.number(),
  }),
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const profiles = await ctx.db.query("profile").collect();
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

    let premiumUsers = 0;
    let adminUsers = 0;
    let onboardedUsers = 0;
    let newUsersLast7Days = 0;
    let unknownCountryCount = 0;
    const platformBreakdown = {
      ios: 0,
      android: 0,
      web: 0,
      unknown: 0,
    };
    const countryCounts = new Map<string, number>();

    for (const profile of profiles) {
      if (profile.isPremium === true) premiumUsers += 1;
      if (profile.isAdmin === true) adminUsers += 1;
      if (profile.hasCompletedOnboarding === true) onboardedUsers += 1;
      if (profile._creationTime >= sevenDaysAgo) newUsersLast7Days += 1;

      const platform = profile.signupPlatform ?? profile.lastPlatform;
      if (platform === "ios") {
        platformBreakdown.ios += 1;
      } else if (platform === "android") {
        platformBreakdown.android += 1;
      } else if (platform === "web") {
        platformBreakdown.web += 1;
      } else {
        platformBreakdown.unknown += 1;
      }

      if (profile.countryCode) {
        countryCounts.set(
          profile.countryCode,
          (countryCounts.get(profile.countryCode) ?? 0) + 1,
        );
      } else {
        unknownCountryCount += 1;
      }
    }

    const topCountries = Array.from(countryCounts.entries())
      .map(([countryCode, count]) => ({ countryCode, count }))
      .sort(
        (a, b) =>
          b.count - a.count || a.countryCode.localeCompare(b.countryCode),
      )
      .slice(0, 10);

    return {
      totalUsers: profiles.length,
      premiumUsers,
      adminUsers,
      onboardedUsers,
      newUsersLast7Days,
      platformBreakdown,
      topCountries,
      unknownCountryCount,
    };
  },
});
