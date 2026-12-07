import { useState } from "react";
import { api } from "@dating-ai/backend";
import type { Id } from "@dating-ai/backend/convex/_generated/dataModel";
import { useAction, useMutation } from "convex/react";
import { useQuery } from "convex-helpers/react/cache";
import { useCatalogCache } from "./useCatalogCache";

export type ReplySuggestionItem = {
  vibe: "playful" | "sweet" | "bold";
  text: string;
};

export type MemoryCategory =
  | "about_you"
  | "preferences"
  | "moments"
  | "inside_jokes";

export type MiniGameType =
  | "would_you_rather"
  | "two_truths"
  | "truth_or_dare"
  | "vibe_check";

export function useEngagement(conversationId: string | undefined) {
  const { catalog: cachedCatalog } = useCatalogCache({ prefetch: true });
  const engagement = useQuery(
    api.features.ai.engagement.getConversationEngagement,
    conversationId
      ? { conversationId: conversationId as Id<"aiConversations"> }
      : "skip",
  );

  const [isSendingGift, setIsSendingGift] = useState(false);
  const [isRequestingVoiceNote, setIsRequestingVoiceNote] = useState(false);
  const [isStartingGame, setIsStartingGame] = useState(false);

  const revealInnerThoughtAction = useAction(
    api.features.ai.engagementActions.revealInnerThought,
  );
  const generateReplySuggestionsAction = useAction(
    api.features.ai.engagementActions.generateReplySuggestions,
  );
  const generateDiaryEntryAction = useAction(
    api.features.ai.engagementActions.generateDiaryEntry,
  );
  const startStoryScenarioMutation = useMutation(
    api.features.ai.engagement.startStoryScenario,
  );
  const endStoryScenarioMutation = useMutation(
    api.features.ai.engagement.endStoryScenario,
  );
  const addMemoryMutation = useMutation(api.features.ai.engagement.addMemory);
  const deleteMemoryMutation = useMutation(
    api.features.ai.engagement.deleteMemory,
  );
  const sendVirtualGiftMutation = useMutation(
    api.features.ai.engagement.sendVirtualGift,
  );
  const startMiniGameAction = useAction(
    api.features.ai.engagementActions.startMiniGame,
  );
  const completeMiniGameMutation = useMutation(
    api.features.ai.engagement.completeMiniGame,
  );
  const requestVoiceNoteAction = useAction(
    api.features.ai.engagementActions.requestVoiceNote,
  );

  const revealInnerThought = async () => {
    if (!conversationId) {
      throw new Error("Conversation not found");
    }
    return await revealInnerThoughtAction({
      conversationId: conversationId as Id<"aiConversations">,
    });
  };

  const generateReplySuggestions = async (): Promise<
    Array<ReplySuggestionItem>
  > => {
    if (!conversationId) {
      return [];
    }
    return await generateReplySuggestionsAction({
      conversationId: conversationId as Id<"aiConversations">,
    });
  };

  const generateDiaryEntry = async () => {
    if (!conversationId) {
      throw new Error("Conversation not found");
    }
    return await generateDiaryEntryAction({
      conversationId: conversationId as Id<"aiConversations">,
    });
  };

  const startStoryScenario = async (
    scenarioId: string,
    platform?: "ios" | "android" | "web",
  ) => {
    if (!conversationId) {
      throw new Error("Conversation not found");
    }
    return await startStoryScenarioMutation({
      conversationId: conversationId as Id<"aiConversations">,
      scenarioId,
      platform,
    });
  };

  const endStoryScenario = async () => {
    if (!conversationId) return;
    await endStoryScenarioMutation({
      conversationId: conversationId as Id<"aiConversations">,
    });
  };

  const addMemory = async (fact: string, category?: MemoryCategory) => {
    if (!conversationId) {
      throw new Error("Conversation not found");
    }
    return await addMemoryMutation({
      conversationId: conversationId as Id<"aiConversations">,
      fact,
      category,
    });
  };

  const deleteMemory = async (memoryId: Id<"conversationMemories">) => {
    await deleteMemoryMutation({ memoryId });
  };

  const sendVirtualGift = async (giftId: string) => {
    if (!conversationId) {
      throw new Error("Conversation not found");
    }
    setIsSendingGift(true);
    try {
      return await sendVirtualGiftMutation({
        conversationId: conversationId as Id<"aiConversations">,
        giftId,
      });
    } finally {
      setIsSendingGift(false);
    }
  };

  const startMiniGame = async (args: {
    gameType: MiniGameType;
    truthOrDareChoice?: "truth" | "dare";
    vibe?: "sweet" | "playful" | "deep";
  }) => {
    if (!conversationId) {
      throw new Error("Conversation not found");
    }
    setIsStartingGame(true);
    try {
      return await startMiniGameAction({
        conversationId: conversationId as Id<"aiConversations">,
        gameType: args.gameType,
        truthOrDareChoice: args.truthOrDareChoice,
        vibe: args.vibe,
      });
    } finally {
      setIsStartingGame(false);
    }
  };

  const completeMiniGame = async (args: {
    gameType: MiniGameType;
    title: string;
    scoreLabel: string;
    summary: string;
    compatibilityBoost?: number;
  }) => {
    if (!conversationId) {
      throw new Error("Conversation not found");
    }
    return await completeMiniGameMutation({
      conversationId: conversationId as Id<"aiConversations">,
      ...args,
    });
  };

  const requestVoiceNote = async (sourceText?: string) => {
    if (!conversationId) {
      throw new Error("Conversation not found");
    }
    setIsRequestingVoiceNote(true);
    try {
      return await requestVoiceNoteAction({
        conversationId: conversationId as Id<"aiConversations">,
        sourceText,
      });
    } finally {
      setIsRequestingVoiceNote(false);
    }
  };

  return {
    engagement,
    isLoading: engagement === undefined,
    gifts: engagement?.gifts ?? [],
    giftCatalog:
      engagement?.giftCatalog ??
      cachedCatalog?.virtualGifts.map((gift) => ({
        ...gift,
        effectiveCredits: gift.credits,
      })) ??
      [],
    scenarios: engagement?.scenarios ?? cachedCatalog?.storyScenarios ?? [],
    miniGames: engagement?.miniGames ?? [],
    freeGamesRemainingToday: engagement?.freeGamesRemainingToday ?? 0,
    freeVoiceNotesRemaining: engagement?.freeVoiceNotesRemaining ?? 0,
    voiceNoteCost: engagement?.voiceNoteCost ?? 2,
    isSendingGift,
    isRequestingVoiceNote,
    isStartingGame,
    revealInnerThought,
    generateReplySuggestions,
    generateDiaryEntry,
    startStoryScenario,
    endStoryScenario,
    addMemory,
    deleteMemory,
    sendVirtualGift,
    startMiniGame,
    completeMiniGame,
    requestVoiceNote,
  };
}
