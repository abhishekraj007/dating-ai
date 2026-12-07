import { v } from "convex/values";
import { internalQuery } from "../../_generated/server";
import { resolveChatLanguage, type AppLanguage } from "../../lib/languages";

/**
 * Internal query to get conversation without auth check.
 * Used by actions that already validated the request.
 */
export const getConversationInternal = internalQuery({
  args: {
    conversationId: v.id("aiConversations"),
  },
  handler: async (ctx, { conversationId }) => {
    return await ctx.db.get(conversationId);
  },
});

/**
 * Internal query to get AI profile without auth check.
 * Used by actions that already validated the request.
 */
export const getProfileInternal = internalQuery({
  args: {
    profileId: v.id("aiProfiles"),
  },
  handler: async (ctx, { profileId }) => {
    return await ctx.db.get(profileId);
  },
});

/**
 * Internal query to get chat image request without auth check.
 * Used by actions processing the request.
 */
export const getChatImageRequestInternal = internalQuery({
  args: {
    requestId: v.id("chatImages"),
  },
  handler: async (ctx, { requestId }) => {
    return await ctx.db.get(requestId);
  },
});

export const getChatVideoRequestInternal = internalQuery({
  args: {
    requestId: v.id("chatVideos"),
  },
  handler: async (ctx, { requestId }) => {
    return await ctx.db.get(requestId);
  },
});

export const getInFlightChatMediaInternal = internalQuery({
  args: {
    conversationId: v.id("aiConversations"),
  },
  handler: async (ctx, { conversationId }) => {
    const [pendingImages, processingImages, pendingVideos, processingVideos] =
      await Promise.all([
        ctx.db
          .query("chatImages")
          .withIndex("by_conversation_and_status", (q) =>
            q.eq("conversationId", conversationId).eq("status", "pending"),
          )
          .collect(),
        ctx.db
          .query("chatImages")
          .withIndex("by_conversation_and_status", (q) =>
            q.eq("conversationId", conversationId).eq("status", "processing"),
          )
          .collect(),
        ctx.db
          .query("chatVideos")
          .withIndex("by_conversation_and_status", (q) =>
            q.eq("conversationId", conversationId).eq("status", "pending"),
          )
          .collect(),
        ctx.db
          .query("chatVideos")
          .withIndex("by_conversation_and_status", (q) =>
            q.eq("conversationId", conversationId).eq("status", "processing"),
          )
          .collect(),
      ]);

    return {
      images: [...pendingImages, ...processingImages],
      videos: [...pendingVideos, ...processingVideos],
    };
  },
});

/**
 * Internal query to resolve the user's preferred chat language.
 */
export const getUserChatLanguageInternal = internalQuery({
  args: {
    userId: v.string(),
  },
  handler: async (ctx, { userId }): Promise<AppLanguage> => {
    const preferences = await ctx.db
      .query("userPreferences")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();

    return resolveChatLanguage(
      preferences?.chatLanguage,
      preferences?.appLanguage,
    );
  },
});

export const getUserProfileInternal = internalQuery({
  args: {
    userId: v.string(),
  },
  handler: async (ctx, { userId }) => {
    return await ctx.db
      .query("profile")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", userId))
      .unique();
  },
});

export const getConversationMemoriesInternal = internalQuery({
  args: {
    conversationId: v.id("aiConversations"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { conversationId, limit }) => {
    const rows = await ctx.db
      .query("conversationMemories")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", conversationId),
      )
      .order("desc")
      .take(limit ?? 15);

    return rows.map((row) => row.fact);
  },
});
