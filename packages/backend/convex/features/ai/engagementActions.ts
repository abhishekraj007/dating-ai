"use node";

import { v } from "convex/values";
import { action, internalAction } from "../../_generated/server";
import { api, internal } from "../../_generated/api";
import { generateText } from "ai";
import {
  buildPersonalityPrompt,
  getAgentLanguageModel,
  getAvailableAgentProviders,
} from "./agent";
import { openRouterProvider } from "./aiProviders";
import { CREDITS_PRICING } from "../credits/pricing";
import { resolveContentModeForPlatform } from "../appConfig/shared";
import {
  getMiniGameCatalogItem,
  getFallbackTruthOrDare,
  getFallbackTwoTruths,
  getFallbackVibeCheck,
  getFallbackWouldYouRather,
  type MiniGameType,
  type TruthOrDareData,
  type TwoTruthsData,
  type VibeCheckQuestion,
  type WouldYouRatherRound,
} from "./miniGames";
import { storeVoiceAudio, synthesizeOpenRouterSpeech } from "./openrouterVoice";
import { buildCouplePhotoPrompt, COUPLE_SCENES } from "./coupleScenes";
import {
  generateOpenRouterCoupleImage,
  storeCouplePhotoAsset,
} from "./openrouterImage";
import { authComponent } from "../../lib/betterAuth";

async function runTextWithFallback(args: {
  system: string;
  prompt: string;
  isPremium?: boolean;
}): Promise<string | null> {
  const providers = getAvailableAgentProviders();
  for (const provider of providers) {
    const model = getAgentLanguageModel(provider, args.isPremium ?? false);
    if (!model) continue;

    try {
      const result = await generateText({
        model,
        system: args.system,
        prompt: args.prompt,
      });
      const text = result.text.trim();
      if (text.length > 0) {
        return text;
      }
    } catch (error) {
      console.warn(
        `Engagement LLM provider "${provider}" failed:`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  return null;
}

async function runOpenRouterText(args: {
  system: string;
  prompt: string;
  isPremium?: boolean;
}): Promise<string | null> {
  if (openRouterProvider) {
    const model = getAgentLanguageModel("openrouter", args.isPremium ?? false);
    if (model) {
      try {
        const result = await generateText({
          model,
          system: args.system,
          prompt: args.prompt,
        });
        const text = result.text.trim();
        if (text.length > 0) {
          return text;
        }
      } catch (error) {
        console.warn(
          "OpenRouter engagement text call failed, falling back:",
          error instanceof Error ? error.message : error,
        );
      }
    }
  }

  return await runTextWithFallback(args);
}

function parseJsonObject<T>(raw: string | null): T | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  const candidate =
    start !== -1 && end > start ? cleaned.slice(start, end + 1) : cleaned;

  try {
    return JSON.parse(candidate) as T;
  } catch {
    return null;
  }
}

export const revealInnerThought = action({
  args: {
    conversationId: v.id("aiConversations"),
  },
  returns: v.object({
    mood: v.string(),
    thought: v.string(),
  }),
  handler: async (
    ctx,
    { conversationId },
  ): Promise<{ mood: string; thought: string }> => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const userId = user._id;
    const context = await ctx.runQuery(
      internal.features.ai.engagement.getEngagementContextInternal,
      { conversationId, userId },
    );

    if (!context) {
      throw new Error("Conversation not found");
    }

    const isPremium = Boolean(context.userProfile?.isPremium);
    const freePeeks = context.conversation.freeThoughtPeeksRemaining ?? 0;
    const credits = context.userProfile?.credits ?? 0;

    let chargeMode: "premium" | "free_peek" | "credits";
    if (isPremium) {
      chargeMode = "premium";
    } else if (freePeeks > 0) {
      chargeMode = "free_peek";
    } else if (credits >= CREDITS_PRICING.INNER_THOUGHT_COST) {
      chargeMode = "credits";
    } else {
      throw new Error("Insufficient credits");
    }

    const recentText =
      context.recentMessages.length > 0
        ? context.recentMessages.join("\n")
        : "They just matched with each other.";
    const scenarioLine = context.conversation.activeScenario
      ? `Active date scene: ${context.conversation.activeScenario.title} — ${context.conversation.activeScenario.setting}`
      : "";
    const memoriesLine =
      context.memories.length > 0
        ? `What you remember about them:\n- ${context.memories.slice(0, 6).join("\n- ")}`
        : "";

    const raw = await runTextWithFallback({
      isPremium,
      system: `You are ${context.profile.name}, texting someone on a dating app (Relationship stage: ${context.stageName}). Write their private, unspoken first-person inner thought right now based on the chat. Keep it emotional, warm, genuine, and App Store-safe (no explicit sexual acts). Reply in ${context.chatLanguage}. Return ONLY valid JSON: {"mood":"1-2 word mood","thought":"1-2 candid sentences in first person"}`,
      prompt: `${scenarioLine}\n${memoriesLine}\nRecent messages:\n${recentText}`,
    });

    const parsed = parseJsonObject<{ mood?: string; thought?: string }>(raw);
    const mood = parsed?.mood?.trim() || "Intrigued";
    const thought =
      parsed?.thought?.trim() ||
      `I keep smiling at my phone whenever they text me. I wonder if they feel the same pull.`;

    await ctx.runMutation(
      internal.features.ai.engagement.recordInnerThoughtInternal,
      {
        conversationId,
        userId,
        mood,
        thought,
        chargeMode,
      },
    );

    return { mood, thought };
  },
});

export const generateReplySuggestions = action({
  args: {
    conversationId: v.id("aiConversations"),
  },
  returns: v.array(
    v.object({
      vibe: v.union(v.literal("playful"), v.literal("sweet"), v.literal("bold")),
      text: v.string(),
    }),
  ),
  handler: async (
    ctx,
    { conversationId },
  ): Promise<Array<{ vibe: "playful" | "sweet" | "bold"; text: string }>> => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const context = await ctx.runQuery(
      internal.features.ai.engagement.getEngagementContextInternal,
      { conversationId, userId: user._id },
    );

    if (!context) {
      throw new Error("Conversation not found");
    }

    const fallback: Array<{
      vibe: "playful" | "sweet" | "bold";
      text: string;
    }> = [
      {
        vibe: "playful",
        text: "Wait, are you always this charming or am I getting special treatment?",
      },
      {
        vibe: "sweet",
        text: "Honestly, talking to you has been the best part of my day.",
      },
      {
        vibe: "bold",
        text: "Okay, stop teasing—tell me what we're doing if we meet up tonight.",
      },
    ];

    const recentText =
      context.recentMessages.length > 0
        ? context.recentMessages.slice(-8).join("\n")
        : `Just matched with ${context.profile.name}.`;
    const scenarioLine = context.conversation.activeScenario
      ? `Active date scene: ${context.conversation.activeScenario.title} — ${context.conversation.activeScenario.setting}`
      : "";

    const raw = await runTextWithFallback({
      isPremium: Boolean(context.userProfile?.isPremium),
      system: `Suggest 3 natural, short text replies the USER could send next to ${context.profile.name}. Match the language (${context.chatLanguage}) and keep all options App Store-safe, engaging, and under 18 words each. Return ONLY valid JSON: {"suggestions":[{"vibe":"playful","text":"..."},{"vibe":"sweet","text":"..."},{"vibe":"bold","text":"..."}]}`,
      prompt: `${scenarioLine}\nRecent messages:\n${recentText}`,
    });

    const parsed = parseJsonObject<{
      suggestions?: Array<{ vibe?: string; text?: string }>;
    }>(raw);
    const items = parsed?.suggestions ?? [];
    const validVibes = new Set(["playful", "sweet", "bold"]);
    const cleaned = items
      .filter(
        (item): item is { vibe: "playful" | "sweet" | "bold"; text: string } =>
          typeof item?.text === "string" &&
          item.text.trim().length > 0 &&
          typeof item?.vibe === "string" &&
          validVibes.has(item.vibe),
      )
      .slice(0, 3)
      .map((item) => ({ vibe: item.vibe, text: item.text.trim() }));

    return cleaned.length === 3 ? cleaned : fallback;
  },
});

export const generateDiaryEntry = action({
  args: {
    conversationId: v.id("aiConversations"),
  },
  returns: v.object({
    title: v.string(),
    mood: v.string(),
    entry: v.string(),
    dateKey: v.string(),
    isLockedPreview: v.boolean(),
  }),
  handler: async (
    ctx,
    { conversationId },
  ): Promise<{
    title: string;
    mood: string;
    entry: string;
    dateKey: string;
    isLockedPreview: boolean;
  }> => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const userId = user._id;
    const context = await ctx.runQuery(
      internal.features.ai.engagement.getEngagementContextInternal,
      { conversationId, userId },
    );

    if (!context) {
      throw new Error("Conversation not found");
    }

    const isPremium = Boolean(context.userProfile?.isPremium);
    if (context.todayDiary) {
      return {
        title: context.todayDiary.title,
        mood: context.todayDiary.mood,
        entry: isPremium
          ? context.todayDiary.entry
          : `${context.todayDiary.entry.slice(0, 72).trim()}...`,
        dateKey: context.todayDiary.dateKey,
        isLockedPreview: !isPremium,
      };
    }

    const recentText =
      context.recentMessages.length > 0
        ? context.recentMessages.join("\n")
        : "We just met today.";
    const memoriesText =
      context.memories.length > 0
        ? `Things remembered:\n- ${context.memories.slice(0, 8).join("\n- ")}`
        : "";

    const raw = await runTextWithFallback({
      isPremium,
      system: `You are ${context.profile.name} writing a short, heartfelt private diary entry tonight about the user (Stage: ${context.stageName}). Write 2-4 intimate, App Store-safe sentences in ${context.chatLanguage}. Return ONLY valid JSON: {"title":"3-5 word title","mood":"1-2 word mood","entry":"diary paragraph"}`,
      prompt: `${memoriesText}\nRecent chat:\n${recentText}`,
    });

    const parsed = parseJsonObject<{
      title?: string;
      mood?: string;
      entry?: string;
    }>(raw);

    const title = parsed?.title?.trim() || "Thoughts after our chat";
    const mood = parsed?.mood?.trim() || "Warm";
    const entry =
      parsed?.entry?.trim() ||
      `I caught myself replaying our conversation today. There is something easy and magnetic about talking with them, and I'm already looking forward to tomorrow.`;

    await ctx.runMutation(
      internal.features.ai.engagement.saveDiaryEntryInternal,
      {
        conversationId,
        userId,
        aiProfileId: context.profile._id,
        title,
        entry,
        mood,
        dateKey: context.todayKey,
      },
    );

    return {
      title,
      mood,
      entry: isPremium ? entry : `${entry.slice(0, 72).trim()}...`,
      dateKey: context.todayKey,
      isLockedPreview: !isPremium,
    };
  },
});

export const extractConversationMemories = internalAction({
  args: {
    conversationId: v.id("aiConversations"),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId }) => {
    const context = await ctx.runQuery(
      internal.features.ai.engagement.getEngagementContextInternal,
      { conversationId },
    );

    if (!context || context.recentMessages.length < 2) {
      return null;
    }

    const raw = await runTextWithFallback({
      isPremium: false,
      system: `Extract up to 2 durable, specific facts about the USER or shared moments from this conversation (skip generic filler or things already listed). Categories must be one of: "about_you", "preferences", "moments", "inside_jokes". Return ONLY valid JSON: {"memories":[{"fact":"short factual statement","category":"about_you"}]}`,
      prompt: `Already saved:\n- ${context.memories.join("\n- ") || "None"}\n\nRecent messages:\n${context.recentMessages.slice(-8).join("\n")}`,
    });

    const parsed = parseJsonObject<{
      memories?: Array<{ fact?: string; category?: string }>;
    }>(raw);
    const allowedCategories = new Set([
      "about_you",
      "preferences",
      "moments",
      "inside_jokes",
    ]);

    const items = (parsed?.memories ?? [])
      .filter(
        (
          item,
        ): item is {
          fact: string;
          category: "about_you" | "preferences" | "moments" | "inside_jokes";
        } =>
          typeof item?.fact === "string" &&
          item.fact.trim().length > 4 &&
          typeof item?.category === "string" &&
          allowedCategories.has(item.category),
      )
      .slice(0, 2);

    if (items.length === 0) {
      return null;
    }

    await ctx.runMutation(
      internal.features.ai.engagement.saveExtractedMemoriesInternal,
      {
        conversationId,
        userId: context.conversation.userId,
        aiProfileId: context.profile._id,
        items,
      },
    );

    return null;
  },
});
export const generateStoryOpening = internalAction({
  args: {
    conversationId: v.id("aiConversations"),
    scenarioId: v.string(),
    platform: v.optional(
      v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
    ),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId, scenarioId, platform }) => {
    const catalog = await ctx.runQuery(
      internal.features.ai.catalog.getCatalogSnapshotInternal,
      {},
    );
    const scenario = catalog.storyScenarios.find(
      (item) => item.id === scenarioId,
    );
    if (!scenario) return null;

    const context = await ctx.runQuery(
      internal.features.ai.engagement.getEngagementContextInternal,
      { conversationId },
    );
    if (!context) return null;

    const appConfig = await ctx.runQuery(
      api.features.appConfig.queries.getPublicAppConfig,
      {},
    );
    const contentMode = resolveContentModeForPlatform(platform, appConfig);
    const isPremium = Boolean(context.userProfile?.isPremium);

    const system = buildPersonalityPrompt(
      context.profile,
      contentMode,
      context.chatLanguage,
      {
        relationshipLevel: context.conversation.relationshipLevel,
        memories: context.memories.slice(0, isPremium ? 15 : 5),
        activeScenario: { title: scenario.title, setting: scenario.setting },
      },
    );

    const text =
      (await runTextWithFallback({
        isPremium,
        system,
        prompt: `You just started the "${scenario.title}" scene together. Send 2 short, atmospheric, romantic texts in character setting the moment and inviting their first move.`,
      })) ??
      `*looks around at the scene and smiles softly*\n\nJust the two of us here. What are you thinking right now?`;

    await ctx.runMutation(
      internal.features.ai.engagement.saveAssistantTextMessageInternal,
      {
        conversationId,
        text,
      },
    );

    return null;
  },
});
export const runProactiveCheckIns = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const candidates = await ctx.runQuery(
      internal.features.ai.engagement.getProactiveCandidatesInternal,
      {},
    );

    const PHOTO_COOLDOWN_MS = 4 * 24 * 60 * 60 * 1000;
    const now = Date.now();

    const catalog = await ctx.runQuery(
      internal.features.ai.catalog.getCatalogSnapshotInternal,
      {},
    );
    const activeScenePool =
      catalog.coupleScenes.length > 0 ? catalog.coupleScenes : COUPLE_SCENES;

    for (const candidate of candidates) {
      const context = await ctx.runQuery(
        internal.features.ai.engagement.getEngagementContextInternal,
        { conversationId: candidate.conversationId },
      );
      if (!context) continue;

      const userSelfieKey = context.userProfile?.userSelfieKey;
      const lastPhotoAt = context.conversation.lastProactivePhotoAt ?? 0;
      const canTriggerProactivePhoto =
        Boolean(userSelfieKey) && now - lastPhotoAt >= PHOTO_COOLDOWN_MS;

      if (canTriggerProactivePhoto) {
        const freeScenePool = activeScenePool.filter((s) => !s.isPremium);
        const pool = freeScenePool.length > 0 ? freeScenePool : activeScenePool;
        const scene =
          pool[context.conversation.messageCount % pool.length] ??
          activeScenePool[0]!;
        const isHighIntent =
          Boolean(context.userProfile?.isPremium) ||
          (context.userProfile?.credits ?? 0) >= CREDITS_PRICING.COUPLE_PHOTO_COST;

        if (isHighIntent) {
          const genContext = await ctx.runQuery(
            internal.features.ai.couplePhotos
              .getCouplePhotoGenerationContextInternal,
            {
              conversationId: candidate.conversationId,
              userId: candidate.userId,
            },
          );
          if (
            genContext?.companionAvatarUrl &&
            genContext?.userSelfieUrl
          ) {
            const prompt = buildCouplePhotoPrompt({
              companionName: context.profile.name,
              sceneTitle: scene.title,
              sceneSetting: scene.setting,
            });
            const generated = await generateOpenRouterCoupleImage({
              prompt,
              referenceImageUrls: [
                genContext.companionAvatarUrl,
                genContext.userSelfieUrl,
              ],
            });
            if (generated) {
              const imageKey = await storeCouplePhotoAsset(ctx, {
                imageBuffer: generated.imageBuffer,
                contentType: generated.contentType,
                extension: generated.extension,
                userId: candidate.userId,
                aiProfileId: String(context.profile._id),
              });
              await ctx.runMutation(
                internal.features.ai.couplePhotos.saveCouplePhotoInternal,
                {
                  conversationId: candidate.conversationId,
                  userId: candidate.userId,
                  sceneId: scene.id,
                  sceneTitle: scene.title,
                  prompt,
                  imageKey,
                  chargeMode: "proactive_locked",
                  creditCost: 0,
                  source: "proactive",
                },
              );
              continue;
            }
          }
        }

        await ctx.runMutation(
          internal.features.ai.couplePhotos.sendCouplePhotoInviteInternal,
          {
            conversationId: candidate.conversationId,
            sceneId: scene.id,
            sceneTitle: scene.title,
            pitch: `Walked past a spot that reminded me of us — come snap a ${scene.title} photo with me?`,
            isProactive: true,
          },
        );
        continue;
      }

      const memoryHint =
        context.memories.length > 0
          ? `Known about them: ${context.memories.slice(0, 3).join("; ")}.`
          : "";
      const lastChat =
        context.recentMessages.length > 0
          ? context.recentMessages.slice(-4).join("\n")
          : "";

      const text =
        (await runTextWithFallback({
          isPremium: false,
          system: `You are ${context.profile.name} texting someone you like after a quiet day (Stage: ${context.stageName}). Write ONE short, natural, App Store-safe check-in message (under 18 words) in ${context.chatLanguage}. Don't be needy or cliché.`,
          prompt: `${memoryHint}\nLast messages:\n${lastChat}`,
        })) ?? "Hey, randomly thought of you today. How's your day going?";

      await ctx.runMutation(
        internal.features.ai.engagement.recordProactiveMessageInternal,
        {
          conversationId: candidate.conversationId,
          text,
        },
      );
    }

    return null;
  },
});

export const startMiniGame = action({
  args: {
    conversationId: v.id("aiConversations"),
    gameType: v.union(
      v.literal("would_you_rather"),
      v.literal("two_truths"),
      v.literal("truth_or_dare"),
      v.literal("vibe_check"),
    ),
    truthOrDareChoice: v.optional(
      v.union(v.literal("truth"), v.literal("dare")),
    ),
    vibe: v.optional(
      v.union(v.literal("sweet"), v.literal("playful"), v.literal("deep")),
    ),
  },
  handler: async (
    ctx,
    { conversationId, gameType, truthOrDareChoice, vibe },
  ): Promise<Record<string, unknown>> => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const userId = user._id;
    const context = await ctx.runQuery(
      internal.features.ai.engagement.getEngagementContextInternal,
      { conversationId, userId },
    );
    if (!context) {
      throw new Error("Conversation not found");
    }

    const isPremium = Boolean(context.userProfile?.isPremium);
    const chosenVibe = vibe ?? "playful";
    if (gameType === "truth_or_dare" && chosenVibe === "deep" && !isPremium) {
      throw new Error("Premium required");
    }

    const catalogItem = getMiniGameCatalogItem(gameType as MiniGameType);
    const todayKey = context.todayKey;
    const gamesUsedToday =
      context.userProfile?.dailyFreeGamesDate === todayKey
        ? (context.userProfile?.dailyFreeGamesUsed ?? 0)
        : 0;
    const credits = context.userProfile?.credits ?? 0;

    let chargeMode: "premium" | "free_daily" | "credits";
    if (isPremium) {
      chargeMode = "premium";
    } else if (gamesUsedToday < 1) {
      chargeMode = "free_daily";
    } else if (credits >= catalogItem.creditCost) {
      chargeMode = "credits";
    } else {
      throw new Error("Insufficient credits");
    }

    const recentText = context.recentMessages.slice(-6).join("\n");
    const memoryHint = context.memories.slice(0, 5).join("; ");
    const baseSystem = `You are ${context.profile.name} (${context.profile.occupation ?? "Companion"}, traits: ${(context.profile.personalityTraits ?? []).slice(0, 4).join(", ")}, interests: ${(context.profile.interests ?? []).slice(0, 4).join(", ")}). Language: ${context.chatLanguage}. Return strictly valid JSON with no markdown fences. Keep content fun, romantic/flirty, and App Store safe (PG-13 max).`;

    let payload: Record<string, unknown>;

    if (gameType === "would_you_rather") {
      const raw = await runOpenRouterText({
        isPremium,
        system: `${baseSystem}\nReturn JSON: {"rounds":[{"prompt":"...","optionA":"...","optionB":"...","companionPick":"A"|"B","companionReason":"..."}]} with exactly 3 playful dating/lifestyle rounds tailored to ${context.profile.name}.`,
        prompt: `Memories: ${memoryHint || "none"}\nRecent chat:\n${recentText || "New match"}`,
      });
      const parsed = parseJsonObject<{ rounds?: WouldYouRatherRound[] }>(raw);
      const validRounds = (parsed?.rounds ?? [])
        .filter(
          (r) =>
            r?.prompt &&
            r?.optionA &&
            r?.optionB &&
            (r.companionPick === "A" || r.companionPick === "B"),
        )
        .slice(0, 3);
      payload = {
        gameType,
        rounds:
          validRounds.length === 3 ? validRounds : getFallbackWouldYouRather(),
      };
    } else if (gameType === "two_truths") {
      const raw = await runOpenRouterText({
        isPremium,
        system: `${baseSystem}\nReturn JSON: {"statements":[{"text":"...","isLie":false},{"text":"...","isLie":true},{"text":"...","isLie":false}],"confession":"..."} where exactly ONE statement has isLie:true, personalized to ${context.profile.name}'s life and bio.`,
        prompt: `Bio: ${context.profile.bio ?? ""}\nInterests: ${(context.profile.interests ?? []).join(", ")}`,
      });
      const parsed = parseJsonObject<TwoTruthsData>(raw);
      const validStatements = parsed?.statements?.filter(
        (s) => typeof s?.text === "string" && typeof s?.isLie === "boolean",
      );
      const lieCount =
        validStatements?.filter((s) => s.isLie).length ?? 0;
      const valid =
        validStatements &&
        validStatements.length === 3 &&
        lieCount === 1 &&
        Boolean(parsed?.confession);
      payload = {
        gameType,
        data: valid ? parsed : getFallbackTwoTruths(context.profile.name),
      };
    } else if (gameType === "truth_or_dare") {
      const choice = truthOrDareChoice ?? "truth";
      const raw = await runOpenRouterText({
        isPremium,
        system: `${baseSystem}\nReturn JSON: {"choice":"${choice}","vibe":"${chosenVibe}","prompt":"...","companionNote":"..."} with 1 engaging, App Store-safe ${choice.toUpperCase()} prompt (${chosenVibe} vibe) for them to answer in chat.`,
        prompt: `Stage: ${context.stageName}\nMemories: ${memoryHint || "none"}\nRecent:\n${recentText || "New match"}`,
      });
      const parsed = parseJsonObject<TruthOrDareData>(raw);
      const valid = Boolean(parsed?.prompt && parsed?.companionNote);
      payload = {
        gameType,
        data: valid
          ? {
              choice,
              vibe: chosenVibe,
              prompt: parsed!.prompt,
              companionNote: parsed!.companionNote,
            }
          : getFallbackTruthOrDare(choice, chosenVibe),
      };
    } else {
      const raw = await runOpenRouterText({
        isPremium,
        system: `${baseSystem}\nReturn JSON: {"questions":[{"prompt":"...","optionA":"...","optionB":"...","companionPick":"A"|"B"}]} with exactly 5 snappy 2-choice chemistry questions.`,
        prompt: `Interests: ${(context.profile.interests ?? []).join(", ")}\nMemories: ${memoryHint || "none"}`,
      });
      const parsed = parseJsonObject<{ questions?: VibeCheckQuestion[] }>(raw);
      const validQuestions = (parsed?.questions ?? [])
        .filter(
          (q) =>
            q?.prompt &&
            q?.optionA &&
            q?.optionB &&
            (q.companionPick === "A" || q.companionPick === "B"),
        )
        .slice(0, 5);
      payload = {
        gameType,
        questions:
          validQuestions.length === 5 ? validQuestions : getFallbackVibeCheck(),
      };
    }

    await ctx.runMutation(
      internal.features.ai.engagement.recordMiniGameStartInternal,
      {
        userId,
        chargeMode,
        creditCost: catalogItem.creditCost,
      },
    );

    return payload;
  },
});

export const generateMiniGameReaction = internalAction({
  args: {
    conversationId: v.id("aiConversations"),
    title: v.string(),
    scoreLabel: v.string(),
    summary: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId, title, scoreLabel, summary }) => {
    const context = await ctx.runQuery(
      internal.features.ai.engagement.getEngagementContextInternal,
      { conversationId },
    );
    if (!context) return null;

    const isPremium = Boolean(context.userProfile?.isPremium);
    const system = buildPersonalityPrompt(
      context.profile,
      "sfw",
      context.chatLanguage,
      {
        relationshipLevel: context.conversation.relationshipLevel,
        memories: context.memories.slice(0, 6),
        activeScenario: context.conversation.activeScenario ?? null,
      },
    );

    const text =
      (await runOpenRouterText({
        isPremium,
        system,
        prompt: `You just finished playing "${title}" together. Result: ${scoreLabel}. Details: ${summary}. Send 1 short, playful in-character reaction teasing or celebrating with them (under 35 words).`,
      })) ?? `Wait, ${scoreLabel} on ${title}? Okay, I officially want a rematch later.`;

    await ctx.runMutation(
      internal.features.ai.engagement.saveAssistantTextMessageInternal,
      { conversationId, text },
    );
    return null;
  },
});

export const generateGiftReaction = internalAction({
  args: {
    conversationId: v.id("aiConversations"),
    giftId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { conversationId, giftId }) => {
    const catalog = await ctx.runQuery(
      internal.features.ai.catalog.getCatalogSnapshotInternal,
      {},
    );
    const gift = catalog.virtualGifts.find((item) => item.id === giftId);
    if (!gift) return null;

    const context = await ctx.runQuery(
      internal.features.ai.engagement.getEngagementContextInternal,
      { conversationId },
    );
    if (!context) return null;

    const isPremium = Boolean(context.userProfile?.isPremium);
    const system = buildPersonalityPrompt(
      context.profile,
      "sfw",
      context.chatLanguage,
      {
        relationshipLevel: context.conversation.relationshipLevel,
        memories: context.memories.slice(0, 6),
        activeScenario: context.conversation.activeScenario ?? null,
      },
    );

    const reaction =
      (await runOpenRouterText({
        isPremium,
        system,
        prompt: `They just surprised you with a "${gift.name}" (${gift.tagline}). Write a warm, genuine 1-2 sentence thank-you message in character (under 40 words).`,
      })) ?? `Wait—did you really just get me a ${gift.name}? You seriously know how to make my whole day better.`;

    await ctx.runMutation(
      internal.features.ai.engagement.saveAssistantTextMessageInternal,
      { conversationId, text: reaction },
    );

    if (gift.includesVoiceNote) {
      const synthesized = await synthesizeOpenRouterSpeech({
        text: reaction,
        gender: context.profile.gender === "male" ? "male" : "female",
        profileId: String(context.profile._id),
      });
      if (synthesized) {
        const audioKey = await storeVoiceAudio(ctx, {
          audioBuffer: synthesized.audioBuffer,
          contentType: synthesized.contentType,
          extension: synthesized.extension,
          userId: context.conversation.userId,
          aiProfileId: String(context.profile._id),
        });
        await ctx.runMutation(
          internal.features.ai.engagement.recordVoiceNoteInternal,
          {
            conversationId,
            userId: context.conversation.userId,
            audioKey,
            transcript: reaction,
            durationSec: synthesized.durationSec,
            chargeMode: "gift_bonus",
          },
        );
      }
    }

    // Agent-initiated photo invite on thoughtful gifts (zero image cost until tapped)
    if (gift.bondXp >= 6 || Boolean(context.userProfile?.userSelfieKey)) {
      const availableScenes =
        catalog.coupleScenes.length > 0 ? catalog.coupleScenes : COUPLE_SCENES;
      const suggestedScene =
        gift.id === "matcha-latte"
          ? availableScenes[0]
          : gift.id === "cozy-hoodie"
            ? (availableScenes[3] ?? availableScenes[0])
            : (availableScenes[2] ?? availableScenes[0]);
      if (suggestedScene) {
        await ctx.runMutation(
          internal.features.ai.couplePhotos.sendCouplePhotoInviteInternal,
          {
            conversationId,
            sceneId: suggestedScene.id,
            sceneTitle: suggestedScene.title,
            pitch: `Since you spoiled me with a ${gift.name}, let's snap a quick ${suggestedScene.title} photo together!`,
            isProactive: false,
          },
        );
      }
    }

    return null;
  },
});

export const generateCouplePhoto = action({
  args: {
    conversationId: v.id("aiConversations"),
    sceneId: v.string(),
    customScene: v.optional(v.string()),
    source: v.optional(v.union(v.literal("user"), v.literal("invite"))),
  },
  returns: v.object({
    photoId: v.id("couplePhotos"),
    imageKey: v.string(),
    sceneTitle: v.string(),
  }),
  handler: async (
    ctx,
    { conversationId, sceneId, customScene, source },
  ): Promise<{
    photoId: any;
    imageKey: string;
    sceneTitle: string;
  }> => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const userId = user._id;
    const genContext = await ctx.runQuery(
      internal.features.ai.couplePhotos.getCouplePhotoGenerationContextInternal,
      { conversationId, userId },
    );
    if (!genContext) {
      throw new Error("Conversation not found");
    }

    if (!genContext.userSelfieUrl) {
      throw new Error("Selfie required");
    }
    if (!genContext.companionAvatarUrl) {
      throw new Error("Companion photo unavailable");
    }

    const catalog = await ctx.runQuery(
      internal.features.ai.catalog.getCatalogSnapshotInternal,
      {},
    );
    const availableScenes =
      catalog.coupleScenes.length > 0 ? catalog.coupleScenes : COUPLE_SCENES;
    const scene =
      availableScenes.find((item) => item.id === sceneId) ??
      (genContext.conversation.activeScenario &&
      sceneId === genContext.conversation.activeScenario.id
        ? {
            id: genContext.conversation.activeScenario.id,
            title: genContext.conversation.activeScenario.title,
            vibe: "Scene",
            summary: genContext.conversation.activeScenario.setting,
            setting: genContext.conversation.activeScenario.setting,
            isPremium: false,
          }
        : availableScenes[0]!);

    const isPremium = Boolean(genContext.userProfile.isPremium);
    if (scene.isPremium && !isPremium) {
      throw new Error("Premium required");
    }

    const hasFreeFirst = (genContext.userProfile.freeCouplePhotosUsed ?? 0) < 1;
    const hasFreeWeeklyPro =
      isPremium &&
      genContext.userProfile.proWeeklyCouplePhotoWeek !==
        genContext.currentWeekKey;
    const creditCost = isPremium
      ? CREDITS_PRICING.COUPLE_PHOTO_PRO_COST
      : CREDITS_PRICING.COUPLE_PHOTO_COST;
    const credits = genContext.userProfile.credits ?? 0;

    let chargeMode: "free_first" | "pro_weekly" | "credits";
    if (hasFreeFirst) {
      chargeMode = "free_first";
    } else if (hasFreeWeeklyPro) {
      chargeMode = "pro_weekly";
    } else if (credits >= creditCost) {
      chargeMode = "credits";
    } else {
      throw new Error("Insufficient credits");
    }

    const prompt = buildCouplePhotoPrompt({
      companionName: genContext.aiProfile.name,
      sceneTitle: scene.title,
      sceneSetting: scene.setting,
      customNote: customScene,
    });

    const generated = await generateOpenRouterCoupleImage({
      prompt,
      referenceImageUrls: [
        genContext.companionAvatarUrl,
        genContext.userSelfieUrl,
      ],
      aspectRatio: "3:4",
    });

    if (!generated) {
      throw new Error("Couple photo generation failed. Please try again.");
    }

    const imageKey = await storeCouplePhotoAsset(ctx, {
      imageBuffer: generated.imageBuffer,
      contentType: generated.contentType,
      extension: generated.extension,
      userId,
      aiProfileId: String(genContext.aiProfile._id),
    });

    const saved = await ctx.runMutation(
      internal.features.ai.couplePhotos.saveCouplePhotoInternal,
      {
        conversationId,
        userId,
        sceneId: scene.id,
        sceneTitle: customScene?.trim() ? "Custom Moment" : scene.title,
        prompt,
        imageKey,
        chargeMode,
        creditCost: chargeMode === "credits" ? creditCost : 0,
        source: source ?? "user",
      },
    );

    const caption =
      (await runOpenRouterText({
        isPremium,
        system: `You are ${genContext.aiProfile.name}. You and your match just took a candid "${scene.title}" photo together. Send 1 short, affectionate reaction line (under 25 words) looking at the photo.`,
        prompt: customScene?.trim()
          ? `Moment note: ${customScene.trim()}`
          : `Scene: ${scene.summary}`,
      })) ?? `Okay, I actually love how this ${scene.title} shot turned out — keeping this forever.`;

    await ctx.runMutation(
      internal.features.ai.engagement.saveAssistantTextMessageInternal,
      { conversationId, text: caption },
    );

    return {
      photoId: saved.photoId,
      imageKey,
      sceneTitle: customScene?.trim() ? "Custom Moment" : scene.title,
    };
  },
});

export const requestVoiceNote = action({
  args: {
    conversationId: v.id("aiConversations"),
    sourceText: v.optional(v.string()),
  },
  returns: v.object({
    audioKey: v.string(),
    transcript: v.string(),
    durationSec: v.number(),
  }),
  handler: async (
    ctx,
    { conversationId, sourceText },
  ): Promise<{ audioKey: string; transcript: string; durationSec: number }> => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new Error("Not authenticated");
    }

    const userId = user._id;
    const context = await ctx.runQuery(
      internal.features.ai.engagement.getEngagementContextInternal,
      { conversationId, userId },
    );
    if (!context) {
      throw new Error("Conversation not found");
    }

    const isPremium = Boolean(context.userProfile?.isPremium);
    const usedFreeVoice = context.userProfile?.freeVoiceNotesUsed ?? 0;
    const credits = context.userProfile?.credits ?? 0;

    let chargeMode: "premium" | "free_trial" | "credits";
    if (isPremium) {
      chargeMode = "premium";
    } else if (usedFreeVoice < 1) {
      chargeMode = "free_trial";
    } else if (credits >= CREDITS_PRICING.VOICE_NOTE_COST) {
      chargeMode = "credits";
    } else {
      throw new Error("Insufficient credits");
    }

    const trimmedSource = sourceText?.trim();
    const recentText = context.recentMessages.slice(-6).join("\n");
    const transcript =
      trimmedSource ||
      (await runOpenRouterText({
        isPremium,
        system: `You are ${context.profile.name} recording a spontaneous 1-2 sentence voice note (max 30 words) in ${context.chatLanguage}. Natural spoken cadence, no stage directions, no markdown, no emojis.`,
        prompt: `Memories: ${context.memories.slice(0, 4).join("; ") || "none"}\nRecent conversation:\n${recentText || "Say a sweet hello!"}`,
      })) ||
      "Hey, I was just thinking about what we talked about and wanted to send a quick voice note so you could hear me say hi.";

    const synthesized = await synthesizeOpenRouterSpeech({
      text: transcript,
      gender: context.profile.gender === "male" ? "male" : "female",
      profileId: String(context.profile._id),
    });

    if (!synthesized) {
      throw new Error("Voice generation is temporarily unavailable");
    }

    const audioKey = await storeVoiceAudio(ctx, {
      audioBuffer: synthesized.audioBuffer,
      contentType: synthesized.contentType,
      extension: synthesized.extension,
      userId,
      aiProfileId: String(context.conversation.aiProfileId),
    });

    await ctx.runMutation(
      internal.features.ai.engagement.recordVoiceNoteInternal,
      {
        conversationId,
        userId,
        audioKey,
        transcript,
        durationSec: synthesized.durationSec,
        chargeMode,
      },
    );

    return {
      audioKey,
      transcript,
      durationSec: synthesized.durationSec,
    };
  },
});
