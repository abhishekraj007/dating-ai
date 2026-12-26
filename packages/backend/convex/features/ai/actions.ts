"use node";

import { v } from "convex/values";
import { internalAction } from "../../_generated/server";
import { internal, api, components } from "../../_generated/api";
import {
  createAIProfileAgent,
  getAvailableAgentProviders,
  getAgentLanguageModel,
  buildPersonalityPrompt,
  getVoiceId,
} from "./agent";
import { generateText } from "ai";
import {
  buildOpeningMessageFallback,
  buildOpeningMessagePrompt,
} from "./openingMessage";
import { r2 } from "../../uploads";
import { saveMessage } from "@convex-dev/agent";
import { generateVideoWithFallback } from "./videoGeneration";
import {
  buildChatImageKey,
  buildChatVideoKey,
  buildChatVideoPosterKey,
  buildImagePrompt,
  buildVideoPrompt,
  fetchRemoteImageAsset,
  buildSheetImagePromptInput,
  buildVideoFramePrompt,
  generateChatReferenceImage,
  getContentModeForPlatform,
  getProfileAvatarUrl,
  getSheetImagePromptSystem,
  getSheetVideoPromptSystem,
  resolveChatImagePrompt,
  resolveChatVideoPrompt,
  type ChatProfileDetails,
  type ChatStyleOptions,
  storeRemoteVideoAsset,
  toChatProfileDetails,
} from "./chatMediaGeneration";
import { resolveContentModeForPlatform } from "../appConfig/shared";
import { buildInFlightMediaContext } from "./chatMediaPlaceholders";
import { IS_DEV } from "./profileGen/constants";
import { storeVoiceAudio, synthesizeOpenRouterSpeech } from "./openrouterVoice";
import { CREDITS_PRICING } from "../credits/pricing";

type ChatErrorCode = "rate_limited" | "generation_failed";

function getChatErrorDetails(error: unknown): {
  code: ChatErrorCode;
  errorMessage: string;
} {
  const typedError = error as {
    message?: string;
    lastError?: {
      statusCode?: number;
      responseBody?: string;
      data?: {
        error?: {
          metadata?: {
            raw?: string;
          };
        };
      };
    };
  };

  const rawDetails = [
    typedError.lastError?.data?.error?.metadata?.raw,
    typedError.lastError?.responseBody,
    typedError.message,
  ]
    .filter((value): value is string => Boolean(value))
    .join(" | ");

  const code =
    typedError.lastError?.statusCode === 429 ||
      /rate.limit|temporarily rate-limited|retry shortly|statusCode\":429/i.test(
        rawDetails,
      )
      ? "rate_limited"
      : "generation_failed";

  return {
    code,
    errorMessage:
      rawDetails ||
      (error instanceof Error ? error.message : "Unknown generation error"),
  };
}

function isPromptCancelled(
  conversation: {
    cancelledPromptMessageIds?: Array<string>;
  } | null,
  promptMessageId: string,
) {
  return (
    conversation?.cancelledPromptMessageIds?.includes(promptMessageId) ?? false
  );
}

type MediaToolName = "generateImage" | "generateVideo";

function getRequestedMediaTool(
  promptContent: string | undefined,
): MediaToolName | null {
  if (!promptContent) {
    return null;
  }

  const normalized = promptContent.toLowerCase();
  if (/\b(video|vid|clip|reel|record)\b/.test(normalized)) {
    return "generateVideo";
  }
  if (/\b(selfie|photo|picture|pic|image|shot|snap)\b/.test(normalized)) {
    return "generateImage";
  }

  return null;
}

async function failPendingAssistantMessages(
  ctx: {
    runQuery: (...args: Array<any>) => Promise<any>;
    runMutation: (...args: Array<any>) => Promise<any>;
  },
  threadId: string,
  errorMessage: string,
) {
  const pendingMessages = await ctx.runQuery(
    components.agent.messages.listMessagesByThreadId,
    {
      threadId,
      order: "desc",
      statuses: ["pending"],
      paginationOpts: { numItems: 10, cursor: null },
    },
  );

  await Promise.all(
    pendingMessages.page.map((message: { _id: string }) =>
      ctx.runMutation(components.agent.messages.updateMessage, {
        messageId: message._id,
        patch: {
          status: "failed",
          error: errorMessage,
          finishReason: "error",
        },
      }),
    ),
  );
}

async function saveRetryableChatErrorMessage(
  ctx: any,
  args: {
    threadId: string;
    userId: string;
    promptMessageId: string;
    agentName: string;
    code: ChatErrorCode;
  },
) {
  await saveMessage(ctx, components.agent, {
    threadId: args.threadId,
    userId: args.userId,
    promptMessageId: args.promptMessageId,
    message: {
      role: "assistant",
      content: JSON.stringify({
        type: "chat_error",
        code: args.code,
        promptMessageId: args.promptMessageId,
        retryable: true,
      }),
    },
    agentName: args.agentName,
  });
}

/**
 * Generate AI response asynchronously with streaming.
 * Called after user sends a message.
 * If the agent uses the generateImage tool, this will trigger actual image generation.
 */
export const generateResponse = internalAction({
  args: {
    conversationId: v.id("aiConversations"),
    promptMessageId: v.string(),
    // Pre-fetched data to avoid redundant queries (optional for backwards compat)
    threadId: v.optional(v.string()),
    userId: v.optional(v.string()),
    aiProfileId: v.optional(v.id("aiProfiles")),
    promptContent: v.optional(v.string()),
    platform: v.optional(
      v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
    ),
  },
  returns: v.null(),
  handler: async (
    ctx,
    {
      conversationId,
      promptMessageId,
      threadId,
      userId,
      aiProfileId,
      promptContent,
      platform,
    },
  ) => {
    const latestConversation = await ctx.runQuery(
      internal.features.ai.internalQueries.getConversationInternal,
      { conversationId },
    );

    if (!latestConversation) {
      console.error("Conversation not found:", conversationId);
      return null;
    }

    if (isPromptCancelled(latestConversation, promptMessageId)) {
      await ctx.runMutation(
        internal.features.ai.mutations.finalizePendingPromptState,
        { conversationId, promptMessageId },
      );
      return null;
    }

    // Use pre-fetched data if available, otherwise fetch (backwards compatibility)
    let convThreadId = threadId;
    let convUserId = userId;
    let profileId = aiProfileId;

    if (!convThreadId || !convUserId || !profileId) {
      const conversation = latestConversation;

      if (!conversation) {
        console.error("Conversation not found:", conversationId);
        return null;
      }
      convThreadId = conversation.threadId;
      convUserId = conversation.userId;
      profileId = conversation.aiProfileId;
    }

    // Get AI profile (still needed for building agent prompt)
    const profile = await ctx.runQuery(
      internal.features.ai.internalQueries.getProfileInternal,
      { profileId: profileId! },
    );

    if (!profile) {
      console.error("Profile not found:", profileId);
      return null;
    }

    const [chatLanguage, userProfile, inFlightMedia, appConfig] =
      await Promise.all([
        ctx.runQuery(
          internal.features.ai.internalQueries.getUserChatLanguageInternal,
          { userId: convUserId! },
        ),
        ctx.runQuery(
          internal.features.ai.internalQueries.getUserProfileInternal,
          { userId: convUserId! },
        ),
        ctx.runQuery(
          internal.features.ai.internalQueries.getInFlightChatMediaInternal,
          { conversationId },
        ),
        ctx.runQuery(api.features.appConfig.queries.getPublicAppConfig, {}),
      ]);

    const isPremium = Boolean(userProfile?.isPremium);
    const memories = await ctx.runQuery(
      internal.features.ai.internalQueries.getConversationMemoriesInternal,
      { conversationId, limit: isPremium ? 15 : 5 },
    );

    const inFlightMediaContext = buildInFlightMediaContext(
      inFlightMedia.images,
      inFlightMedia.videos,
    );

    // Determine content mode based on app config and request platform.
    // Missing config or unknown platform defaults to "sfw"; semi_nsfw takes precedence over nsfw.
    const contentMode = resolveContentModeForPlatform(platform, appConfig);

    // Try each configured provider in preferred order (primary first, then
    // the fallback). This lets us degrade gracefully when the primary
    // provider errors out - e.g. Vercel AI Gateway returning HTTP 402
    // "insufficient funds", or OpenRouter temporarily rate-limiting. If the
    // first provider fails cleanly before any tokens stream, the second
    // provider gets to retry on the same prompt.
    const providers = getAvailableAgentProviders();
    if (providers.length === 0) {
      console.error(
        "No AI agent provider configured. Set AI_GATEWAY_API_KEY and/or OPENROUTER_API_KEY.",
      );
      await ctx.runMutation(
        internal.features.ai.mutations.finalizePendingPromptState,
        { conversationId, promptMessageId },
      );
      return null;
    }

    let result: Awaited<
      ReturnType<ReturnType<typeof createAIProfileAgent>["streamText"]>
    > | null = null;
    let lastError: unknown = null;

    for (const provider of providers) {
      try {
        const agent = createAIProfileAgent(
          profile,
          provider,
          contentMode,
          chatLanguage,
          inFlightMediaContext,
          {
            isPremium,
            relationshipLevel: latestConversation.relationshipLevel,
            memories,
            activeScenario: latestConversation.activeScenario ?? null,
          },
        );
        result = await agent.streamText(
          ctx,
          { threadId: convThreadId!, userId: convUserId! },
          { promptMessageId },
          { saveStreamDeltas: true },
        );
        break;
      } catch (error) {
        lastError = error;
        console.warn(
          `AI agent provider "${provider}" failed:`,
          error instanceof Error ? error.message : error,
        );

        // If the user cancelled mid-attempt, stop immediately - do not try
        // the fallback provider and do not surface a retryable error.
        const cancelSnapshot = await ctx.runQuery(
          internal.features.ai.internalQueries.getConversationInternal,
          { conversationId },
        );
        if (isPromptCancelled(cancelSnapshot, promptMessageId)) {
          await ctx.runMutation(
            internal.features.ai.mutations.finalizePendingPromptState,
            { conversationId, promptMessageId },
          );
          return null;
        }
      }
    }

    if (!result) {
      const error = lastError;
      const { code, errorMessage } = getChatErrorDetails(error);

      console.error("All AI agent providers failed:", error);

      await failPendingAssistantMessages(ctx, convThreadId!, errorMessage);

      try {
        await saveRetryableChatErrorMessage(ctx, {
          threadId: convThreadId!,
          userId: convUserId!,
          promptMessageId,
          agentName: profile.name,
          code,
        });
      } catch (messageError) {
        console.error(
          "Failed to save retryable chat error message:",
          messageError,
        );
      }

      await ctx.runMutation(
        internal.features.ai.mutations.finalizePendingPromptState,
        { conversationId, promptMessageId },
      );

      return null;
    }

    const currentConversation = await ctx.runQuery(
      internal.features.ai.internalQueries.getConversationInternal,
      { conversationId },
    );

    if (isPromptCancelled(currentConversation, promptMessageId)) {
      await ctx.runMutation(
        internal.features.ai.mutations.finalizePendingPromptState,
        { conversationId, promptMessageId },
      );
      return null;
    }

    // Alternative approach: Query the thread messages directly to find tool calls
    // The tool calls are stored in the message parts with type "tool-generateImage"
    const messagesResult = await ctx.runQuery(
      components.agent.messages.listMessagesByThreadId,
      {
        threadId: convThreadId!,
        order: "desc",
        paginationOpts: { numItems: 5, cursor: null },
      },
    );

    console.log("Thread messages count:", messagesResult.page.length);

    // Get the order of the current response to only process new tool calls
    const currentOrder = result.order;
    const requestedMediaTool = getRequestedMediaTool(promptContent);
    console.log("Current response order:", currentOrder);

    for (const message of messagesResult.page) {
      // Only process messages from the current response (same order)
      // This prevents re-processing tool calls from previous messages
      if (message.order !== currentOrder) {
        continue;
      }

      // Check if this message has tool calls in its content
      const content = message.message?.content;
      if (Array.isArray(content)) {
        for (const contentPart of content) {
          if (typeof contentPart !== "object" || contentPart === null) {
            continue;
          }

          if (
            contentPart.type === "tool-call" &&
            "toolName" in contentPart &&
            contentPart.toolName === "generateVideo" &&
            (!requestedMediaTool || requestedMediaTool === "generateVideo")
          ) {
            console.log("Found generateVideo tool call:", contentPart);

            const args = ("args" in contentPart ? contentPart.args : {}) as {
              description?: string;
              hairstyle?: string;
              clothing?: string;
              scene?: string;
            };

            try {
              const requestId = await ctx.runMutation(
                internal.features.ai.mutations.createChatVideoRequestInternal,
                {
                  conversationId,
                  userId: convUserId!,
                  aiProfileId: profileId!,
                  platform,
                  prompt: args.description || "A video",
                  promptMessageId,
                  styleOptions: {
                    hairstyle: args.hairstyle,
                    clothing: args.clothing,
                    scene: args.scene,
                    description: args.description,
                  },
                },
              );
              if (!requestId) {
                await ctx.runMutation(
                  internal.features.ai.mutations.finalizePendingPromptState,
                  { conversationId, promptMessageId },
                );
                return null;
              }
              console.log("Video request created successfully");
              await ctx.runMutation(
                internal.features.ai.mutations.finalizePendingPromptState,
                { conversationId, promptMessageId },
              );
              return null;
            } catch (error) {
              console.error(
                "Failed to create video request from agent:",
                error,
              );
            }
          }

          if (
            contentPart.type === "tool-call" &&
            "toolName" in contentPart &&
            contentPart.toolName === "generateImage" &&
            (!requestedMediaTool || requestedMediaTool === "generateImage")
          ) {
            console.log("Found generateImage tool call:", contentPart);

            const args = ("args" in contentPart ? contentPart.args : {}) as {
              description?: string;
              hairstyle?: string;
              clothing?: string;
              scene?: string;
            };

            // Create the image request via mutation
            try {
              const requestId = await ctx.runMutation(
                internal.features.ai.mutations.createChatImageRequestInternal,
                {
                  conversationId,
                  userId: convUserId!,
                  aiProfileId: profileId!,
                  platform,
                  prompt: args.description || "A selfie",
                  promptMessageId,
                  styleOptions: {
                    hairstyle: args.hairstyle,
                    clothing: args.clothing,
                    scene: args.scene,
                    description: args.description,
                  },
                },
              );
              if (!requestId) {
                await ctx.runMutation(
                  internal.features.ai.mutations.finalizePendingPromptState,
                  { conversationId, promptMessageId },
                );
                return null;
              }
              console.log("Image request created successfully");
              // Only create one image request per response
              await ctx.runMutation(
                internal.features.ai.mutations.finalizePendingPromptState,
                { conversationId, promptMessageId },
              );
              return null;
            } catch (error) {
              console.error(
                "Failed to create image request from agent:",
                error,
              );
            }
          }
        }
      }
    }

    await ctx.runMutation(
      internal.features.ai.mutations.finalizePendingPromptState,
      { conversationId, promptMessageId },
    );

    if (
      !isPremium &&
      !latestConversation.hasSentTeaserPhoto &&
      latestConversation.messageCount ===
        CREDITS_PRICING.TEASER_PHOTO_TRIGGER_MESSAGE_COUNT &&
      (profile.profileImageKeys?.length ?? 0) > 0
    ) {
      await ctx.scheduler.runAfter(
        1200,
        internal.features.ai.mutations.saveTeaserPhotoMessage,
        { conversationId },
      );
    }

    if (
      latestConversation.messageCount >= 2 &&
      latestConversation.messageCount % 4 === 0
    ) {
      await ctx.scheduler.runAfter(
        0,
        internal.features.ai.engagementActions.extractConversationMemories,
        { conversationId },
      );
    }

    return null;
  },
});

async function writeMediaPrompt(
  profile: ChatProfileDetails,
  styleOptions: ChatStyleOptions,
  system: string,
): Promise<string | null> {
  const providers = getAvailableAgentProviders();
  const prompt = buildSheetImagePromptInput(profile, styleOptions);

  for (const provider of providers) {
    const model = getAgentLanguageModel(provider);
    if (!model) {
      continue;
    }

    try {
      const result = await generateText({
        model,
        system,
        prompt,
      });
      const text = result.text.trim();
      if (text.length > 0) {
        return text;
      }
    } catch (error) {
      console.warn(
        `Media prompt provider "${provider}" failed:`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  return null;
}

/**
 * Generate a custom chat image.
 * Uses Nekos API in development (fast, free) and Replicate Flux in production.
 * In production, uses the profile's avatar as reference for character consistency.
 */
export const generateChatImage = internalAction({
  args: {
    requestId: v.id("chatImages"),
  },
  handler: async (
    ctx,
    { requestId },
  ): Promise<
    | { success: true; imageKey: string }
    | { success: false; error: string }
    | null
  > => {
    // Update status to processing
    await ctx.runMutation(
      internal.features.ai.mutations.updateChatImageRequest,
      {
        requestId,
        status: "processing",
      },
    );

    // Get request details
    const request = await ctx.runQuery(
      internal.features.ai.internalQueries.getChatImageRequestInternal,
      { requestId },
    );

    if (!request) {
      console.error("Chat image request not found:", requestId);
      return null;
    }

    // Get AI profile for reference image and details
    const profile = await ctx.runQuery(
      internal.features.ai.internalQueries.getProfileInternal,
      { profileId: request.aiProfileId },
    );

    if (!profile) {
      await ctx.runMutation(
        internal.features.ai.mutations.updateChatImageRequest,
        {
          requestId,
          status: "failed",
          errorMessage: "Profile not found",
        },
      );
      return null;
    }

    try {
      console.log("Generating image, isDev:", IS_DEV);

      const contentMode = await getContentModeForPlatform(ctx, request.platform);
      const styleOptions = request.styleOptions ?? {};
      const profileDetails = toChatProfileDetails(profile);
      const resolvedPrompt = resolveChatImagePrompt(
        profileDetails,
        styleOptions,
        request.prompt,
      );
      const shouldWritePrompt =
        !resolvedPrompt.agentPrompt || contentMode !== "nsfw";
      const promptInputStyleOptions =
        resolvedPrompt.agentPrompt && !styleOptions.description?.trim()
          ? { ...styleOptions, description: request.prompt }
          : styleOptions;
      const rewrittenPrompt = shouldWritePrompt
        ? await writeMediaPrompt(
            profileDetails,
            promptInputStyleOptions,
            getSheetImagePromptSystem(contentMode),
          )
        : null;
      const prompt =
        rewrittenPrompt ??
        (!resolvedPrompt.agentPrompt && contentMode !== "nsfw"
          ? buildImagePrompt(profileDetails, {
              ...styleOptions,
              description: undefined,
            })
          : resolvedPrompt.prompt);

      console.log("Generating image with prompt:", prompt);
      console.log(
        "Using reference image:",
        profile.avatarImageKey ? "yes" : "no",
      );

      const imageResult = await generateChatReferenceImage({
        prompt,
        avatarImageKey: profile.avatarImageKey,
        enableSafety: contentMode !== "nsfw",
      });

      if (!imageResult.success) {
        throw new Error(imageResult.error);
      }

      console.log("Image generated with model:", imageResult.model);
      console.log("Image URL:", imageResult.imageUrl);

      const { data, extension } = await fetchRemoteImageAsset(
        imageResult.imageUrl,
      );
      const imageKey = buildChatImageKey(
        request.userId,
        request.aiProfileId,
        requestId,
        extension,
      );
      await r2.store(ctx, data, imageKey);

      // Update request status to completed
      await ctx.runMutation(
        internal.features.ai.mutations.updateChatImageRequest,
        {
          requestId,
          status: "completed",
          imageKey,
        },
      );

      console.log("Image generated and saved successfully:", imageKey);

      return { success: true, imageKey };
    } catch (error) {
      console.error("Image generation failed:", error);

      await ctx.runMutation(
        internal.features.ai.mutations.updateChatImageRequest,
        {
          requestId,
          status: "failed",
          errorMessage:
            error instanceof Error ? error.message : "Unknown error occurred",
        },
      );

      return { success: false, error: String(error) };
    }
  },
});

/**
 * Generate a custom chat video.
 */
export const generateChatVideo = internalAction({
  args: {
    requestId: v.id("chatVideos"),
  },
  handler: async (
    ctx,
    { requestId },
  ): Promise<
    | { success: true; videoKey: string }
    | { success: false; error: string }
    | null
  > => {
    await ctx.runMutation(
      internal.features.ai.mutations.updateChatVideoRequest,
      {
        requestId,
        status: "processing",
      },
    );

    const request = await ctx.runQuery(
      internal.features.ai.internalQueries.getChatVideoRequestInternal,
      { requestId },
    );

    if (!request) {
      console.error("Chat video request not found:", requestId);
      return null;
    }

    const profile = await ctx.runQuery(
      internal.features.ai.internalQueries.getProfileInternal,
      { profileId: request.aiProfileId },
    );

    if (!profile) {
      await ctx.runMutation(
        internal.features.ai.mutations.updateChatVideoRequest,
        {
          requestId,
          status: "failed",
          errorMessage: "Profile not found",
        },
      );
      return null;
    }

    try {
      console.log("Generating video, isDev:", IS_DEV);

      const contentMode = await getContentModeForPlatform(ctx, request.platform);
      const styleOptions = request.styleOptions ?? {};
      const profileDetails = toChatProfileDetails(profile);
      const resolvedPrompt = resolveChatVideoPrompt(
        profileDetails,
        styleOptions,
        request.prompt,
      );
      const shouldWritePrompt =
        !resolvedPrompt.agentPrompt || contentMode !== "nsfw";
      const promptInputStyleOptions =
        resolvedPrompt.agentPrompt && !styleOptions.description?.trim()
          ? { ...styleOptions, description: request.prompt }
          : styleOptions;
      const rewrittenPrompt = shouldWritePrompt
        ? await writeMediaPrompt(
            profileDetails,
            promptInputStyleOptions,
            getSheetVideoPromptSystem(contentMode),
          )
        : null;

      let videoPrompt: string;
      let framePrompt: string;
      if (rewrittenPrompt !== null) {
        videoPrompt = rewrittenPrompt;
        framePrompt = rewrittenPrompt;
      } else if (!resolvedPrompt.agentPrompt && contentMode !== "nsfw") {
        const sanitizedFallbackOptions = {
          ...styleOptions,
          description: undefined,
        };
        videoPrompt = buildVideoPrompt(profileDetails, sanitizedFallbackOptions);
        framePrompt = buildVideoFramePrompt(
          profileDetails,
          sanitizedFallbackOptions,
        );
      } else {
        videoPrompt = resolvedPrompt.prompt;
        framePrompt = resolvedPrompt.agentPrompt
          ? videoPrompt
          : buildVideoFramePrompt(profileDetails, styleOptions);
      }

      console.log("Generating video frame with prompt:", framePrompt);
      console.log(
        "Using avatar for frame generation:",
        profile.avatarImageKey ? "yes" : "no",
      );

      const enableSafety = contentMode !== "nsfw";

      const frameResult = await generateChatReferenceImage({
        prompt: framePrompt,
        avatarImageKey: profile.avatarImageKey,
        enableSafety,
      });

      if (!frameResult.success) {
        throw new Error(frameResult.error);
      }

      console.log("Video frame generated with model:", frameResult.model);
      console.log("Frame URL:", frameResult.imageUrl);

      const { data: posterData, extension: posterExtension } =
        await fetchRemoteImageAsset(frameResult.imageUrl);
      const posterKey = buildChatVideoPosterKey(
        request.userId,
        request.aiProfileId,
        requestId,
        posterExtension,
      );
      await r2.store(ctx, posterData, posterKey);

      console.log("Video poster saved:", posterKey);
      console.log("Generating video with prompt:", videoPrompt);

      const avatarUrl = await getProfileAvatarUrl(profile.avatarImageKey);
      const referenceImageUrls = [avatarUrl, frameResult.imageUrl].filter(
        (url): url is string => url !== null && url.length > 0,
      );

      const videoResult = await generateVideoWithFallback({
        prompt: videoPrompt,
        referenceImageUrls,
        duration: styleOptions.duration,
        enableSafety,
        isDev: IS_DEV,
      });

      if (!videoResult.success) {
        throw new Error(videoResult.error);
      }

      console.log("Video generated with model:", videoResult.model);
      console.log("Video URL:", videoResult.videoUrl);

      const videoKey = buildChatVideoKey(
        request.userId,
        request.aiProfileId,
        requestId,
      );
      await storeRemoteVideoAsset(ctx, videoResult.videoUrl, videoKey);

      await ctx.runMutation(
        internal.features.ai.mutations.updateChatVideoRequest,
        {
          requestId,
          status: "completed",
          videoKey,
          posterKey,
        },
      );

      console.log("Video generated and saved successfully:", videoKey);

      return { success: true, videoKey };
    } catch (error) {
      console.error("Video generation failed:", error);

      await ctx.runMutation(
        internal.features.ai.mutations.updateChatVideoRequest,
        {
          requestId,
          status: "failed",
          errorMessage:
            error instanceof Error ? error.message : "Unknown error occurred",
        },
      );

      return { success: false, error: String(error) };
    }
  },
});

/**
 * Generate voice message using ElevenLabs TTS.
 * TODO: Implement actual ElevenLabs API integration.
 */
export const generateVoiceMessage = internalAction({
  args: {
    conversationId: v.id("aiConversations"),
    text: v.string(),
  },
  returns: v.union(v.object({ audioKey: v.string() }), v.null()),
  handler: async (
    ctx,
    { conversationId, text },
  ): Promise<{ audioKey: string } | null> => {
    // Get conversation
    const conversation = await ctx.runQuery(
      internal.features.ai.internalQueries.getConversationInternal,
      { conversationId },
    );

    if (!conversation) {
      console.error("Conversation not found:", conversationId);
      return null;
    }

    // Get AI profile for voice ID
    const profile = await ctx.runQuery(
      internal.features.ai.internalQueries.getProfileInternal,
      { profileId: conversation.aiProfileId },
    );

    if (!profile) {
      console.error("Profile not found:", conversation.aiProfileId);
      return null;
    }

    const synthesized = await synthesizeOpenRouterSpeech({
      text,
      gender: profile.gender === "male" ? "male" : "female",
      profileId: String(profile._id),
    });

    if (synthesized) {
      const audioKey = await storeVoiceAudio(ctx, {
        audioBuffer: synthesized.audioBuffer,
        contentType: synthesized.contentType,
        extension: synthesized.extension,
        userId: conversation.userId,
        aiProfileId: String(conversation.aiProfileId),
      });
      return { audioKey };
    }

    const elevenLabsKey = process.env.ELEVENLABS_API_KEY;
    if (!elevenLabsKey) {
      console.log(
        "Voice generation skipped: OpenRouter TTS failed and ELEVENLABS_API_KEY is not configured.",
      );
      return null;
    }

    const voiceId = getVoiceId(profile);
    const ttsResponse = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": elevenLabsKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: text.slice(0, 500),
          model_id: "eleven_multilingual_v2",
        }),
      },
    );

    if (!ttsResponse.ok) {
      console.warn(
        `ElevenLabs TTS failed (${ttsResponse.status}):`,
        await ttsResponse.text().catch(() => "unknown"),
      );
      return null;
    }

    const audioBuffer = new Uint8Array(await ttsResponse.arrayBuffer());
    const audioKey = `chatVoices/${conversation.userId}/${conversation.aiProfileId}/${Date.now()}.mp3`;
    await r2.store(ctx, audioBuffer, audioKey);

    return { audioKey };
  },
});

export const generateOpeningMessage = internalAction({
  args: {
    conversationId: v.id("aiConversations"),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId }) => {
    const conversation = await ctx.runQuery(
      internal.features.ai.internalQueries.getConversationInternal,
      { conversationId },
    );

    if (!conversation) {
      return null;
    }

    const profile = await ctx.runQuery(
      internal.features.ai.internalQueries.getProfileInternal,
      { profileId: conversation.aiProfileId },
    );

    if (!profile) {
      await ctx.runMutation(
        internal.features.ai.mutations.finalizeOpeningMessage,
        {
          conversationId,
          preview: "",
          status: "failed",
        },
      );
      return null;
    }

    const chatLanguage = await ctx.runQuery(
      internal.features.ai.internalQueries.getUserChatLanguageInternal,
      { userId: conversation.userId },
    );

    const fallback = buildOpeningMessageFallback(profile, chatLanguage);
    const providers = getAvailableAgentProviders();
    let openingText = fallback;

    for (const provider of providers) {
      const model = getAgentLanguageModel(provider);
      if (!model) {
        continue;
      }

      try {
        const result = await generateText({
          model,
          system: buildPersonalityPrompt(profile, "sfw", chatLanguage),
          prompt: buildOpeningMessagePrompt(profile, chatLanguage),
        });
        const text = result.text.trim();
        if (text.length > 0) {
          openingText = text.replace(/^["']|["']$/g, "");
          break;
        }
      } catch (error) {
        console.warn(
          `Opening message provider "${provider}" failed:`,
          error instanceof Error ? error.message : error,
        );
      }
    }

    await saveMessage(ctx, components.agent, {
      threadId: conversation.threadId,
      userId: conversation.userId,
      message: {
        role: "assistant",
        content: openingText,
      },
      agentName: profile.name,
    });

    await ctx.runMutation(
      internal.features.ai.mutations.finalizeOpeningMessage,
      {
        conversationId,
        preview: openingText,
        status: "ready",
      },
    );

    const userProfile = await ctx.runQuery(
      internal.features.ai.internalQueries.getUserProfileInternal,
      { userId: conversation.userId },
    );

    if (!userProfile?.isPremium) {
      await ctx.scheduler.runAfter(
        900,
        internal.features.ai.mutations.saveOpeningTeaserPack,
        { conversationId },
      );
    }

    return null;
  },
});
