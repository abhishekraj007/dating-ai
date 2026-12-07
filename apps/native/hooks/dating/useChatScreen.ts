import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import { Alert, BackHandler, Platform } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Id } from "@dating-ai/backend/convex/_generated/dataModel";
import { useConversation } from "./useConversations";
import {
  useMessages,
  useSendMessage,
  useDeleteMessage,
  useClearChat,
} from "./useMessages";
import { useRequestChatMedia } from "./useImageRequest";
import type { MediaRequestOptions } from "./useImageRequest";
import { useChatScroll } from "./useChatScroll";
import { useBubblePacing } from "./useBubblePacing";
import { useChatKeyboardList } from "./useChatKeyboardList";
import { CREDIT_COSTS, useCredits } from "./useCredits";
import { useEngagement, type ReplySuggestionItem } from "./useEngagement";
import { useCouplePhotos } from "./useCouplePhotos";
import { normalizeVideoDuration, videoCreditCost } from "@/lib/video-duration";
import { useTranslation } from "@/hooks/use-translation";
import { usePurchases } from "@/contexts/purchases-context";

const AI_RESPONSE_WAIT_TIMEOUT_MS = 15000;
const openedCreditsRequiredMessageIds = new Set<string>();

function getLatestCreditsRequiredMessageId(
  messages: Array<{ _id: string; role: string; content: string }>,
) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message.role === "user") {
      continue;
    }

    try {
      const parsed = JSON.parse(message.content);
      if (parsed?.type === "credits_required") {
        return message._id;
      }
    } catch {
      continue;
    }
  }

  return null;
}

export function useChatScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const handleGoBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/(root)/(main)/(tabs)/chats");
  };

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (router.canGoBack()) {
          return false;
        }
        router.replace("/(root)/(main)/(tabs)/chats");
        return true;
      },
    );
    return () => subscription.remove();
  }, [router]);
  // Map Platform.OS to the supported platform values. macOS is treated as iOS.
  const platform: "ios" | "android" | "web" =
    Platform.OS === "android"
      ? "android"
      : Platform.OS === "web"
        ? "web"
        : "ios";
  const [message, setMessage] = useState("");
  const [isStopRequested, setIsStopRequested] = useState(false);
  const lastSubmittedInputRef = useRef("");
  const {
    listRef,
    composerRef,
    contentInsetEndAdjustment,
    scrollMessageToEnd,
    onComposerLayout,
  } = useChatKeyboardList();

  // Keyboard composer state
  const [composerHeight, setComposerHeight] = useState(48);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [blurTrigger, setBlurTrigger] = useState(0);
  const isKeyboardOpen = keyboardHeight > 0;

  // Dismiss keyboard when tapping outside
  const dismissKeyboard = useCallback(() => {
    setBlurTrigger((current) => current + 1);
  }, []);

  // Conversation and messages
  const { conversation, isLoading: isLoadingConversation } =
    useConversation(id);
  const threadId = conversation?.threadId;
  const {
    messages: rawMessages,
    isLoading: isLoadingMessages,
    hasMore,
    loadMore,
    isAITyping,
    hasInvisibleStreamingMessage,
  } = useMessages(
    threadId,
    id as Id<"aiConversations">,
    Boolean(conversation?.pendingPromptMessageId),
  );

  const { sendMessage, sendMessageWithOptimistic, retryMessage, stopResponse } =
    useSendMessage();

  // Credits and engagement for client-side checking
  const {
    credits,
    isPremium,
    canSendFreeText,
    hasEnoughCredits,
  } = useCredits();
  const {
    engagement,
    gifts,
    giftCatalog,
    scenarios: storyScenarios,
    miniGames,
    freeGamesRemainingToday,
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
  } = useEngagement(id);
  const {
    hasSelfie,
    selfieUrl,
    hasFreeFirstPhoto,
    hasFreeWeeklyProPhoto,
    effectiveCost: couplePhotoCost,
    scenes: coupleScenes,
    couplePhotos,
    isUploadingSelfie,
    isGeneratingPhoto,
    unlockingPhotoId: unlockingCouplePhotoId,
    pickAndUploadSelfie,
    deleteUserSelfie,
    generateCouplePhoto,
    unlockCouplePhoto,
  } = useCouplePhotos(id);
  const { presentPaywall } = usePurchases();

  // Derive profile
  const profile = conversation?.profile;

  // Image request state
  const [isImageSheetOpen, setIsImageSheetOpen] = useState(false);
  const [isRequestingImage, setIsRequestingImage] = useState(false);
  const { requestMedia } = useRequestChatMedia();
  const { deleteMessage } = useDeleteMessage();
  const { clearChat } = useClearChat();
  const [isClearing, setIsClearing] = useState(false);
  const popoverRef = useRef<any>(null);

  // Message actions sheet
  const [isMessageActionsOpen, setIsMessageActionsOpen] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<{
    id: string;
    order: number;
  } | null>(null);

  // Topics and suggestions sheets
  const [isTopicsSheetOpen, setIsTopicsSheetOpen] = useState(false);
  const [isSuggestionsSheetOpen, setIsSuggestionsSheetOpen] = useState(false);
  const [isMemoriesSheetOpen, setIsMemoriesSheetOpen] = useState(false);
  const [isStorySheetOpen, setIsStorySheetOpen] = useState(false);
  const [isMiniGamesSheetOpen, setIsMiniGamesSheetOpen] = useState(false);
  const [isGiftStoreSheetOpen, setIsGiftStoreSheetOpen] = useState(false);
  const [isCouplePhotoSheetOpen, setIsCouplePhotoSheetOpen] = useState(false);
  const [couplePhotoInitialSceneId, setCouplePhotoInitialSceneId] = useState<
    string | null
  >(null);
  const [isActionsSheetOpen, setIsActionsSheetOpen] = useState(false);
  const [isChatLanguageOpen, setIsChatLanguageOpen] = useState(false);
  const [isVideoDurationOpen, setIsVideoDurationOpen] = useState(false);
  const [isRevealingThought, setIsRevealingThought] = useState(false);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [replySuggestions, setReplySuggestions] = useState<
    Array<ReplySuggestionItem>
  >([]);

  const [isSending, setIsSending] = useState(false);
  const [pendingAssistantState, setPendingAssistantState] = useState<{
    conversationKey: string;
    baselineOrder: number;
  } | null>(null);
  const pendingAssistantTimeoutRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);

  const conversationKey = threadId ?? id ?? null;
  const { messages, isPacingPending, typingRenderKey } = useBubblePacing({
    messages: rawMessages,
    conversationKey,
    isLoading: isLoadingMessages,
    isStopRequested,
  });
  const latestCreditsRequiredMessageId = useMemo(
    () => getLatestCreditsRequiredMessageId(messages),
    [messages],
  );

  const clearPendingAssistantState = useCallback(() => {
    if (pendingAssistantTimeoutRef.current) {
      clearTimeout(pendingAssistantTimeoutRef.current);
      pendingAssistantTimeoutRef.current = null;
    }
    setPendingAssistantState(null);
  }, []);

  const startPendingAssistantState = useCallback(() => {
    if (!conversationKey) {
      return;
    }

    const baselineOrder =
      messages.length > 0
        ? Math.max(...messages.map((entry) => entry.order))
        : -1;

    clearPendingAssistantState();
    setPendingAssistantState({ conversationKey, baselineOrder });
    pendingAssistantTimeoutRef.current = setTimeout(() => {
      setPendingAssistantState((current) =>
        current?.conversationKey === conversationKey ? null : current,
      );
      pendingAssistantTimeoutRef.current = null;
    }, AI_RESPONSE_WAIT_TIMEOUT_MS);
  }, [clearPendingAssistantState, conversationKey, messages]);

  const hasAIResponseAfterSend = useMemo(() => {
    if (
      !pendingAssistantState ||
      pendingAssistantState.conversationKey !== conversationKey
    ) {
      return false;
    }

    return messages.some(
      (entry) =>
        entry.role !== "user" &&
        entry.order > pendingAssistantState.baselineOrder,
    );
  }, [conversationKey, messages, pendingAssistantState]);

  const isWaitingForAI =
    pendingAssistantState !== null &&
    pendingAssistantState.conversationKey === conversationKey &&
    !isAITyping &&
    !hasAIResponseAfterSend;

  const isOpeningPending =
    conversation?.openingMessageStatus === "pending" && messages.length === 0;
  const hasFreeTextMessages = (conversation?.freeMessagesRemaining ?? 0) > 0;

  const isResponseStreaming =
    !isStopRequested && (isAITyping || isWaitingForAI);
  const showTypingIndicator =
    isOpeningPending ||
    (!isStopRequested &&
      (hasInvisibleStreamingMessage || isWaitingForAI || isPacingPending));

  const handleOpenCreditsModal = useCallback(() => {
    setIsImageSheetOpen(false);
    void presentPaywall();
  }, [presentPaywall]);

  const handleOpenBuyCredits = useCallback(() => {
    setIsImageSheetOpen(false);

    if (profile?.name) {
      router.push({
        pathname: "/buy-credits",
        params: { name: profile.name },
      });
      return;
    }

    router.push("/buy-credits");
  }, [profile?.name, router]);

  // Chat scroll behavior
  const {
    shouldLoadMore,
    handleScroll,
    handleScrollBeginDrag,
    handleScrollEnd,
    scrollToBottom,
    prepareForNewTurn,
    markUserInteraction,
    showScrollToBottom,
    hasUnseenMessages,
    isFollowingLatest,
  } = useChatScroll({
    listRef,
    messages,
    conversationId: threadId ?? id,
    isLoading: isLoadingMessages,
    scrollMessageToEnd,
  });

  useEffect(() => {
    if (!pendingAssistantState) {
      return;
    }

    if (
      pendingAssistantState.conversationKey !== conversationKey ||
      isAITyping ||
      hasAIResponseAfterSend
    ) {
      clearPendingAssistantState();
    }
  }, [
    clearPendingAssistantState,
    conversationKey,
    hasAIResponseAfterSend,
    isAITyping,
    pendingAssistantState,
  ]);

  useEffect(() => {
    return () => {
      if (pendingAssistantTimeoutRef.current) {
        clearTimeout(pendingAssistantTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isAITyping && !isWaitingForAI) {
      setIsStopRequested(false);
      if (hasAIResponseAfterSend) {
        lastSubmittedInputRef.current = "";
      }
    }
  }, [hasAIResponseAfterSend, isAITyping, isWaitingForAI]);

  useEffect(() => {
    if (!latestCreditsRequiredMessageId) {
      return;
    }

    if (openedCreditsRequiredMessageIds.has(latestCreditsRequiredMessageId)) {
      return;
    }

    openedCreditsRequiredMessageIds.add(latestCreditsRequiredMessageId);
    handleOpenBuyCredits();
  }, [handleOpenBuyCredits, latestCreditsRequiredMessageId]);

  const sendConversationMessage = useCallback(
    async (content: string, options?: { optimistic?: boolean }) => {
      if (!id || isSending) {
        return false;
      }

      if (
        !isPremium &&
        !hasFreeTextMessages &&
        !canSendFreeText &&
        !hasEnoughCredits("TEXT_MESSAGE")
      ) {
        handleOpenBuyCredits();
        return false;
      }

      prepareForNewTurn();
      setIsStopRequested(false);
      setIsSending(true);
      startPendingAssistantState();

      try {
        if (options?.optimistic) {
          await sendMessageWithOptimistic(
            {
              conversationId: id as Id<"aiConversations">,
              content,
              platform,
            },
            threadId,
          );
        } else {
          await sendMessage({
            conversationId: id as Id<"aiConversations">,
            content,
            platform,
          });
        }

        return true;
      } catch (error: unknown) {
        clearPendingAssistantState();
        markUserInteraction();
        const errorMessage =
          error instanceof Error ? error.message : String(error);

        if (errorMessage.includes("Insufficient credits")) {
          handleOpenBuyCredits();
        } else {
          console.error("Failed to send message:", error);
          Alert.alert(t("alerts.error"), t("alerts.tryAgainMoment"));
        }

        return false;
      } finally {
        setIsSending(false);
      }
    },
    [
      canSendFreeText,
      clearPendingAssistantState,
      hasEnoughCredits,
      hasFreeTextMessages,
      handleOpenBuyCredits,
      id,
      isPremium,
      isSending,
      markUserInteraction,
      t,
      platform,
      prepareForNewTurn,
      sendMessage,
      sendMessageWithOptimistic,
      startPendingAssistantState,
      threadId,
    ],
  );

  const handleSend = useCallback(
    (text: string) => {
      if (!text.trim() || !id || isSending) return;

      const content = text.trim();

      lastSubmittedInputRef.current = content;
      setMessage("");
      void sendConversationMessage(content, { optimistic: true });
    },
    [id, isSending, sendConversationMessage],
  );

  const handleStopResponse = useCallback(async () => {
    if (!id || !isResponseStreaming) {
      return;
    }

    clearPendingAssistantState();
    setIsStopRequested(true);
    setIsSending(false);

    if (lastSubmittedInputRef.current) {
      setMessage(lastSubmittedInputRef.current);
    }

    try {
      await stopResponse({ conversationId: id as Id<"aiConversations"> });
    } catch (error) {
      setIsStopRequested(false);
      console.error("Failed to stop response:", error);
      Alert.alert(t("alerts.error"), t("chat.stopFailed"));
    }
  }, [clearPendingAssistantState, id, isResponseStreaming, stopResponse, t]);

  const handleMessageChange = useCallback(
    (text: string) => {
      markUserInteraction();
      setMessage(text);
    },
    [markUserInteraction],
  );

  const handleImageRequest = useCallback(
    async (options: MediaRequestOptions) => {
      if (!id) return;

      const requiredCredits =
        options.mediaType === "video"
          ? videoCreditCost(normalizeVideoDuration(options.duration))
          : CREDIT_COSTS.IMAGE_REQUEST;

      if (credits < requiredCredits) {
        handleOpenBuyCredits();
        return;
      }

      setIsRequestingImage(true);
      try {
        await requestMedia(id, options, platform);
        setIsImageSheetOpen(false);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes("Insufficient credits")) {
          handleOpenBuyCredits();
        } else {
          console.error("Failed to request media:", error);
        }
      } finally {
        setIsRequestingImage(false);
      }
    },
    [id, requestMedia, credits, handleOpenBuyCredits, platform],
  );

  const handleOpenImageSheet = () => {
    markUserInteraction();
    dismissKeyboard();
    setIsImageSheetOpen(true);
  };

  const handleStartQuiz = useCallback(async () => {
    if (!id || isSending) return;
    dismissKeyboard();
    await sendConversationMessage("Let's play quiz!");
  }, [dismissKeyboard, id, isSending, sendConversationMessage]);

  const handleOpenTopicsSheet = () => {
    markUserInteraction();
    dismissKeyboard();
    setIsTopicsSheetOpen(true);
  };

  const loadReplySuggestions = async () => {
    if (!id || isLoadingSuggestions) return;
    setIsLoadingSuggestions(true);
    try {
      const items = await generateReplySuggestions();
      setReplySuggestions(items);
    } catch (error) {
      console.error("Failed to generate reply suggestions:", error);
    } finally {
      setIsLoadingSuggestions(false);
    }
  };

  const handleOpenSuggestionsSheet = () => {
    markUserInteraction();
    dismissKeyboard();
    setIsSuggestionsSheetOpen(true);
    void loadReplySuggestions();
  };

  const handleOpenMemoriesSheet = () => {
    markUserInteraction();
    dismissKeyboard();
    setIsMemoriesSheetOpen(true);
  };

  const handleOpenStorySheet = () => {
    markUserInteraction();
    dismissKeyboard();
    setIsStorySheetOpen(true);
  };

  const handleRevealInnerThought = async () => {
    if (!id || isRevealingThought) return;
    markUserInteraction();
    dismissKeyboard();

    const freePeeks = engagement?.freeThoughtPeeksRemaining ?? 0;
    if (
      !isPremium &&
      freePeeks <= 0 &&
      !hasEnoughCredits("INNER_THOUGHT")
    ) {
      handleOpenBuyCredits();
      return;
    }

    setIsRevealingThought(true);
    try {
      await revealInnerThought();
      scrollToBottom(true);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (errorMessage.includes("Insufficient credits")) {
        handleOpenBuyCredits();
      } else {
        console.error("Failed to reveal inner thought:", error);
        Alert.alert(t("alerts.error"), t("alerts.tryAgainMoment"));
      }
    } finally {
      setIsRevealingThought(false);
    }
  };

  const handleStartScenario = async (scenarioId: string) => {
    if (!id) return;
    try {
      await startStoryScenario(scenarioId, platform);
      setIsStorySheetOpen(false);
      scrollToBottom(true);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (errorMessage.includes("Premium required")) {
        setIsStorySheetOpen(false);
        void presentPaywall();
      } else {
        console.error("Failed to start story scenario:", error);
        Alert.alert(t("alerts.error"), t("alerts.tryAgainMoment"));
      }
    }
  };

  const handleEndScenario = async () => {
    try {
      await endStoryScenario();
    } catch (error) {
      console.error("Failed to end story scenario:", error);
    }
  };

  const handleOpenGamesSheet = () => {
    dismissKeyboard();
    setIsMiniGamesSheetOpen(true);
  };

  const handleOpenGiftsSheet = () => {
    dismissKeyboard();
    setIsGiftStoreSheetOpen(true);
  };

  const handleOpenCouplePhotoSheet = (sceneId?: string) => {
    dismissKeyboard();
    setCouplePhotoInitialSceneId(sceneId ?? null);
    setIsCouplePhotoSheetOpen(true);
  };

  const handlePickCoupleSelfie = async (
    source: "library" | "camera",
  ): Promise<boolean> => {
    setIsCouplePhotoSheetOpen(false);
    await new Promise((resolve) => setTimeout(resolve, 350));
    let reopened = false;
    const reopenSheet = () => {
      if (reopened) return;
      reopened = true;
      setIsCouplePhotoSheetOpen(true);
    };
    try {
      return await pickAndUploadSelfie(source, {
        onPickerDismissed: reopenSheet,
      });
    } finally {
      reopenSheet();
    }
  };

  const handleGenerateCouplePhoto = async (args: {
    sceneId: string;
    customScene?: string;
  }) => {
    await generateCouplePhoto({
      sceneId: args.sceneId,
      customScene: args.customScene,
      source: couplePhotoInitialSceneId ? "invite" : "user",
    });
    scrollToBottom(true);
  };

  const handleAcceptCoupleInvite = (sceneId: string) => {
    handleOpenCouplePhotoSheet(sceneId);
  };

  const handleUnlockCouplePhoto = async (photoId: Id<"couplePhotos">) => {
    try {
      await unlockCouplePhoto(photoId);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes("Insufficient credits")) {
        handleOpenBuyCredits();
      } else {
        console.error("Failed to unlock couple photo:", error);
        Alert.alert(t("alerts.error"), t("alerts.tryAgainMoment"));
      }
    }
  };

  const unlockedCouplePhotoIds = new Set(
    couplePhotos
      .filter((photo: { isLocked: boolean }) => !photo.isLocked)
      .map((photo: { _id: Id<"couplePhotos"> }) => String(photo._id)),
  );

  const handleRequestVoiceNote = async () => {
    if (!id || isRequestingVoiceNote || isSending) return;
    dismissKeyboard();
    try {
      await requestVoiceNote();
      scrollToBottom(true);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (errorMessage.includes("Insufficient credits")) {
        handleOpenBuyCredits();
      } else {
        console.error("Failed to request voice note:", error);
        Alert.alert(t("alerts.error"), t("alerts.tryAgainMoment"));
      }
    }
  };

  const handleSendGift = async (giftId: string) => {
    const result = await sendVirtualGift(giftId);
    scrollToBottom(true);
    return result;
  };

  const handleCompleteMiniGame = async (args: {
    gameType:
      | "would_you_rather"
      | "two_truths"
      | "truth_or_dare"
      | "vibe_check";
    title: string;
    scoreLabel: string;
    summary: string;
    compatibilityBoost?: number;
  }) => {
    const result = await completeMiniGame(args);
    scrollToBottom(true);
    return result;
  };

  const handleSendTruthOrDareToChat = async (promptText: string) => {
    await completeMiniGame({
      gameType: "truth_or_dare",
      title: "Truth or Dare",
      scoreLabel: "In Chat",
      summary: promptText,
    });
    await handleSend(promptText);
  };

  const handleOpenMessageActions = useCallback(
    (messageId: string, messageOrder: number) => {
      markUserInteraction();
      dismissKeyboard();
      setSelectedMessage({ id: messageId, order: messageOrder });
      setIsMessageActionsOpen(true);
    },
    [dismissKeyboard, markUserInteraction],
  );

  const handleDeleteMessage = useCallback(async () => {
    if (!selectedMessage) return;
    if (
      pendingAssistantState &&
      selectedMessage.order > pendingAssistantState.baselineOrder
    ) {
      clearPendingAssistantState();
    }
    try {
      await deleteMessage(
        id as string,
        selectedMessage.id,
        selectedMessage.order,
      );
    } catch (error) {
      console.error("Failed to delete message:", error);
    }
    setSelectedMessage(null);
  }, [
    clearPendingAssistantState,
    deleteMessage,
    id,
    pendingAssistantState,
    selectedMessage,
  ]);

  const handleQuizAnswer = useCallback(
    async (answer: string) => {
      if (!id || isSending) return;

      await sendConversationMessage(answer);
    },
    [id, isSending, sendConversationMessage],
  );

  const handleEndQuiz = useCallback(async () => {
    if (!id || isSending) return;
    await sendConversationMessage("End the quiz");
  }, [id, isSending, sendConversationMessage]);

  const handleTopicSelect = useCallback(
    async (topic: { id: string; label: string; prompt: string }) => {
      if (!id || isSending) return;

      setIsTopicsSheetOpen(false);

      await sendConversationMessage(topic.prompt);
    },
    [id, isSending, sendConversationMessage],
  );

  const handleSuggestionSelect = useCallback(
    async (suggestion: string) => {
      if (!id || isSending) return;

      setIsSuggestionsSheetOpen(false);

      await sendConversationMessage(suggestion);
    },
    [id, isSending, sendConversationMessage],
  );

  const handleRetryFailedResponse = useCallback(
    async (promptMessageId: string) => {
      if (!id || isSending) {
        return;
      }

      dismissKeyboard();
      setIsSending(true);
      startPendingAssistantState();

      try {
        await retryMessage({
          conversationId: id as Id<"aiConversations">,
          promptMessageId,
        });
      } catch (error) {
        clearPendingAssistantState();
        console.error("Failed to retry response:", error);
        Alert.alert(
          t("alerts.error"),
          error instanceof Error ? error.message : t("chat.retryFailed"),
        );
      } finally {
        setIsSending(false);
      }
    },
    [
      clearPendingAssistantState,
      dismissKeyboard,
      id,
      isSending,
      retryMessage,
      startPendingAssistantState,
      t,
    ],
  );

  const handleOpenChatLanguage = useCallback(() => {
    popoverRef.current?.close();
    setIsChatLanguageOpen(true);
  }, []);

  const handleOpenVideoDuration = useCallback(() => {
    popoverRef.current?.close();
    setIsVideoDurationOpen(true);
  }, []);

  const handleClearChat = useCallback(() => {
    popoverRef.current?.close();
    Alert.alert(
      t("chat.clearTitle"),
      t("chat.clearBody", { name: profile?.name ?? t("chat.thisAi") }),
      [
        { text: t("alerts.cancel"), style: "cancel" },
        {
          text: t("chat.clear"),
          style: "destructive",
          onPress: async () => {
            if (!id) return;
            setIsClearing(true);
            clearPendingAssistantState();
            try {
              await clearChat(id, threadId);
            } catch (error) {
              console.error("Failed to clear chat:", error);
              Alert.alert(t("alerts.error"), t("chat.clearFailed"));
            } finally {
              setIsClearing(false);
            }
          },
        },
      ],
    );
  }, [clearChat, clearPendingAssistantState, id, profile?.name, t, threadId]);

  // Determine which quiz question should be interactive
  const interactiveQuizQuestionId = useMemo(() => {
    if (!messages.length) return null;

    let lastQuizQuestionId: string | null = null;
    let lastQuizQuestionIndex = -1;

    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.role !== "user") {
        try {
          const parsed = JSON.parse(msg.content);
          if (parsed.type === "quiz_question") {
            lastQuizQuestionId = msg._id;
            lastQuizQuestionIndex = i;
            break;
          }
        } catch {
          // Not JSON
        }
      }
    }

    if (!lastQuizQuestionId || lastQuizQuestionIndex === -1) return null;

    for (let i = lastQuizQuestionIndex + 1; i < messages.length; i++) {
      const msg = messages[i];
      if (msg.role === "user") return null;
      try {
        const parsed = JSON.parse(msg.content);
        if (
          parsed.type === "quiz_answer_result" ||
          parsed.type === "quiz_end"
        ) {
          return null;
        }
      } catch {
        // Not JSON
      }
    }

    return lastQuizQuestionId;
  }, [messages]);

  // LegendList contentInsetEndAdjustment reserves space for the floating composer.
  return {
    // Navigation
    id,
    router,

    // Refs
    listRef,
    composerRef,
    popoverRef,

    // Conversation data
    conversation,
    profile,
    messages,
    threadId,

    // Loading states
    isLoadingConversation,
    isLoadingMessages,
    isClearing,
    isSending,
    isRequestingImage,
    credits,

    // Pagination
    hasMore,
    loadMore,
    shouldLoadMore,

    // Scroll handlers
    handleScroll,
    scrollToBottom,
    showScrollToBottom,
    contentInsetEndAdjustment,
    onComposerLayout,
    handleScrollBeginDrag,
    handleScrollEnd,
    hasUnseenMessages,
    isFollowingLatest,

    // Keyboard state
    composerHeight,
    setComposerHeight,
    setKeyboardHeight,
    blurTrigger,
    isKeyboardOpen,
    dismissKeyboard,

    // Message input
    message,
    setMessage: handleMessageChange,

    // Typing indicator
    showTypingIndicator,
    typingRenderKey,
    isResponseStreaming,
    isAITyping,
    // Sheet states
    isImageSheetOpen,
    setIsImageSheetOpen,
    isMessageActionsOpen,
    setIsMessageActionsOpen,
    isTopicsSheetOpen,
    setIsTopicsSheetOpen,
    isSuggestionsSheetOpen,
    setIsSuggestionsSheetOpen,
    isMemoriesSheetOpen,
    setIsMemoriesSheetOpen,
    isStorySheetOpen,
    setIsStorySheetOpen,
    isMiniGamesSheetOpen,
    setIsMiniGamesSheetOpen,
    isGiftStoreSheetOpen,
    setIsGiftStoreSheetOpen,
    isCouplePhotoSheetOpen,
    setIsCouplePhotoSheetOpen,
    couplePhotoInitialSceneId,
    isActionsSheetOpen,
    setIsActionsSheetOpen,
    isChatLanguageOpen,
    setIsChatLanguageOpen,
    isVideoDurationOpen,
    setIsVideoDurationOpen,
    isRevealingThought,
    isRequestingVoiceNote,
    isSendingGift,
    isStartingGame,
    isLoadingSuggestions,
    replySuggestions,
    engagement,
    gifts,
    giftCatalog,
    storyScenarios,
    miniGames,
    freeGamesRemainingToday,
    hasSelfie,
    selfieUrl,
    hasFreeFirstPhoto,
    hasFreeWeeklyProPhoto,
    couplePhotoCost,
    coupleScenes,
    couplePhotos,
    unlockedCouplePhotoIds,
    isUploadingSelfie,
    isGeneratingPhoto,
    unlockingCouplePhotoId,
    isPremium,

    // Computed values
    interactiveQuizQuestionId,

    // Handlers
    handleSend,
    handleStopResponse,
    handleOpenImageSheet,
    handleImageRequest,
    handleStartQuiz,
    handleOpenTopicsSheet,
    handleOpenSuggestionsSheet,
    handleRefreshSuggestions: loadReplySuggestions,
    handleOpenMemoriesSheet,
    handleOpenStorySheet,
    handleRevealInnerThought,
    handleStartScenario,
    handleEndScenario,
    handleOpenGamesSheet,
    handleOpenGiftsSheet,
    handleOpenCouplePhotoSheet,
    handleGenerateCouplePhoto,
    handleAcceptCoupleInvite,
    handleUnlockCouplePhoto,
    pickAndUploadSelfie: handlePickCoupleSelfie,
    deleteUserSelfie,
    handleRequestVoiceNote,
    handleSendGift,
    handleStartMiniGame: startMiniGame,
    handleCompleteMiniGame,
    handleSendTruthOrDareToChat,
    addMemory,
    deleteMemory,
    generateDiaryEntry,
    handleOpenMessageActions,
    handleDeleteMessage,
    handleQuizAnswer,
    handleEndQuiz,
    handleTopicSelect,
    handleSuggestionSelect,
    handleRetryFailedResponse,
    handleClearChat,
    handleOpenChatLanguage,
    handleOpenVideoDuration,
    handleOpenCreditsModal,
    handleOpenBuyCredits,
    handleGoBack,
  };
}
