import { View, Text, Pressable, useWindowDimensions } from "react-native";
import { Stack } from "expo-router";
import {
  KeyboardGestureArea,
  KeyboardStickyView,
} from "react-native-keyboard-controller";
import {
  useSafeAreaInsets,
  SafeAreaView,
} from "react-native-safe-area-context";
import { Button, Avatar, Skeleton, Spinner, Popover } from "heroui-native";
import { CachedAvatarImage } from "@/components/cached-avatar-image";
import {
  BookHeart,
  Brain,
  Camera,
  ChevronLeft,
  MessageCircle,
  MoreVertical,
  Trash2,
  Video,
  X,
} from "lucide-react-native";
import { LanguageSheet } from "@/components/language/language-sheet";
import {
  ChatForm,
  ChatMessageList,
  ChatPaywallSheet,
  CouplePhotoSheet,
  GiftStoreSheet,
  ImageRequestSheet,
  LevelBadge,
  MemoriesSheet,
  MessageActionsSheet,
  MiniGamesSheet,
  OnboardingPaywallSheet,
  StoryScenariosSheet,
  TopicsSheet,
  SuggestionsSheet,
  VideoDurationSheet,
} from "@/components/dating";
import { useChatScreen } from "@/hooks/dating";
import { useThemeColor } from "heroui-native";
import { useTranslation } from "@/hooks/use-translation";

export default function ChatScreen() {
  const { t } = useTranslation();
  const { bottom: safeAreaBottom } = useSafeAreaInsets();
  const accentColor = useThemeColor("accent");
  const foregroundColor = useThemeColor("foreground");
  const foregroundColorMuted = useThemeColor("muted");
  const { height } = useWindowDimensions();
  const emptyHeight = height - 350;

  const {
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
    hasUnseenMessages,
    isFollowingLatest,
    contentInsetEndAdjustment,
    onComposerLayout,
    handleScrollBeginDrag,
    handleScrollEnd,

    // Keyboard state
    composerHeight,
    setComposerHeight,
    setKeyboardHeight,
    blurTrigger,
    isKeyboardOpen,
    dismissKeyboard,

    // Message input
    message,
    setMessage,

    // Typing indicator
    showTypingIndicator,
    typingRenderKey,
    isResponseStreaming,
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
    isStartingScenario,
    unlockingCouplePhotoId,
    isPremium,

    // Computed values
    interactiveQuizQuestionId,

    // Handlers
    handleSend,
    handleStopResponse,
    handleOpenImageSheet,
    handleImageRequest,
    handleOpenTopicsSheet,
    handleOpenSuggestionsSheet,
    handleRefreshSuggestions,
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
    pickAndUploadSelfie,
    deleteUserSelfie,
    handleRequestVoiceNote,
    handleSendGift,
    handleStartMiniGame,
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
    isChatLocked,
    hasLockedTeasers,
    teaserImageUrl,
    freeMessagesTotalRemaining,
    isOnboardingPaywallOpen,
    closeOnboardingPaywall,
    chatPaywallReason,
    closeChatPaywall,
    isUnlockingPro,
    handleUnlockPro,
    handleBuyCreditsInstead,
    handleOpenPhotoPaywall,
    handleOpenVoicePaywall,
    handleOpenLockedChatPaywall,
  } = useChatScreen();

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
      <Stack.Screen options={{ gestureEnabled: router.canGoBack() }} />
      <View style={{ flex: 1 }}>
        {/* Header */}
        <View className="flex-row items-center justify-between px-2 py-2 border-b border-border bg-transparent">
          <View className="flex-row items-center gap-2">
            <Button
              variant="tertiary"
              size="sm"
              isIconOnly
              onPress={handleGoBack}
              className="rounded-full"
            >
              <ChevronLeft size={24} color={foregroundColor} />
            </Button>
            {isLoadingConversation ? (
              <>
                <Skeleton className="w-10 h-10 rounded-full" />
                <View>
                  <Skeleton className="h-4 w-24 rounded" />
                </View>
              </>
            ) : (
              <Pressable
                onPress={() => {
                  if (conversation?.aiProfileId) {
                    router.push(
                      `/(root)/(main)/profile/${conversation.aiProfileId}`,
                    );
                  }
                }}
                className="flex-row items-center gap-2 active:opacity-70"
              >
                <Avatar size="sm" alt={profile?.name ?? "AI"}>
                  {profile?.avatarUrl ? (
                    <CachedAvatarImage uri={profile.avatarUrl} />
                  ) : (
                    <Avatar.Fallback>
                      {profile?.name?.[0] ?? "AI"}
                    </Avatar.Fallback>
                  )}
                </Avatar>
                <View style={{ flexDirection: "column" }} className="gap-0.5">
                  <Text className="text-foreground font-semibold text-base">
                    {profile?.name ?? "AI"}
                  </Text>
                  <Pressable
                    onPress={handleOpenMemoriesSheet}
                    className="flex-row items-center gap-1.5 active:opacity-70"
                  >
                    <LevelBadge
                      level={conversation?.relationshipLevel ?? 1}
                      size="sm"
                      showStageName
                    />
                  </Pressable>
                </View>
              </Pressable>
            )}
          </View>
          <View className="flex-row items-center gap-1">
            <Button
              variant="tertiary"
              size="sm"
              isIconOnly
              onPress={handleOpenMemoriesSheet}
              className="rounded-full"
              accessibilityLabel="Bond and memories"
            >
              <Brain size={19} color={foregroundColor} />
            </Button>
            <Popover>
              <Popover.Trigger ref={popoverRef} asChild>
                <Button
                  variant="tertiary"
                  size="sm"
                  isIconOnly
                  className="rounded-full"
                >
                  {isClearing ? (
                    <Spinner size="sm" />
                  ) : (
                    <MoreVertical size={20} color={foregroundColor} />
                  )}
                </Button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Overlay />
                <Popover.Content
                  presentation="popover"
                  placement="bottom"
                  align="end"
                  className="rounded-xl p-2"
                  width={200}
                >
                  <Pressable
                    onPress={handleOpenChatLanguage}
                    className="flex-row items-center gap-3 px-3 py-3 rounded-lg active:bg-surface"
                  >
                    <MessageCircle size={20} color={foregroundColor} />
                    <Text className="text-foreground text-base font-medium">
                      {t("account.item.chatLanguage")}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={handleOpenVideoDuration}
                    className="flex-row items-center gap-3 px-3 py-3 rounded-lg active:bg-surface"
                  >
                    <Video size={20} color={foregroundColor} />
                    <Text className="text-foreground text-base font-medium">
                      {t("videoDuration.menu")}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={handleClearChat}
                    className="flex-row items-center gap-3 px-3 py-3 rounded-lg active:bg-surface"
                  >
                    <Trash2 size={20} color="#ef4444" />
                    <Text className="text-red-500 text-base font-medium">
                      {t("chat.clearTitle")}
                    </Text>
                  </Pressable>
                </Popover.Content>
              </Popover.Portal>
            </Popover>
          </View>
        </View>

        {engagement?.activeScenario ? (
          <View className="flex-row items-center justify-between px-4 py-2 bg-surface/90 border-b border-border gap-2">
            <Pressable
              onPress={handleOpenStorySheet}
              className="flex-row items-center gap-2 flex-1 active:opacity-70"
            >
              <BookHeart size={15} color={foregroundColorMuted} />
              <Text
                className="text-foreground text-xs font-medium flex-1"
                numberOfLines={1}
              >
                {t("story.activeBanner", {
                  title: engagement.activeScenario.title,
                })}
              </Text>
            </Pressable>
            <Button
              size="sm"
              variant="secondary"
              onPress={() =>
                handleOpenCouplePhotoSheet(engagement.activeScenario!.id)
              }
            >
              <Camera size={12} color={foregroundColor} />
              <Button.Label className="text-foreground text-xs">
                {t("couplePhoto.snapBanner")}
              </Button.Label>
            </Button>
            <Button size="sm" variant="ghost" onPress={handleEndScenario}>
              <X size={14} color={foregroundColorMuted} />
              <Button.Label className="text-muted">
                {t("story.endScene")}
              </Button.Label>
            </Button>
          </View>
        ) : null}

        <View style={{ flex: 1 }}>
          <KeyboardGestureArea interpolator="ios" style={{ flex: 1 }}>
            <ChatMessageList
              listRef={listRef}
              messages={messages}
              conversationKey={threadId ?? id ?? "chat"}
              conversationExists={Boolean(conversation)}
              isLoadingConversation={isLoadingConversation}
              isLoadingMessages={isLoadingMessages}
              hasMore={hasMore}
              shouldLoadMore={shouldLoadMore}
              loadMore={loadMore}
              profile={profile}
              interactiveQuizQuestionId={interactiveQuizQuestionId}
              isSending={isSending}
              isGeneratingCouplePhoto={isGeneratingPhoto}
              isFollowingLatest={isFollowingLatest}
              isResponseStreaming={isResponseStreaming}
              showTypingIndicator={showTypingIndicator}
              typingRenderKey={typingRenderKey}
              emptyHeight={emptyHeight}
              keyboardOffset={safeAreaBottom}
              foregroundColorMuted={foregroundColorMuted}
              contentInsetEndAdjustment={contentInsetEndAdjustment}
              onScroll={handleScroll}
              onScrollBeginDrag={handleScrollBeginDrag}
              onScrollEnd={handleScrollEnd}
              onGoBack={handleGoBack}
              onSendGreeting={() => handleSend("Hi")}
              onQuizAnswer={handleQuizAnswer}
              onEndQuiz={handleEndQuiz}
              onRetryChatError={handleRetryFailedResponse}
              onBuyCredits={handleOpenBuyCredits}
              onSubscribe={handleOpenCreditsModal}
              onOpenMessageActions={handleOpenMessageActions}
              onAcceptCoupleInvite={handleAcceptCoupleInvite}
              onUnlockCouplePhoto={handleUnlockCouplePhoto}
              unlockedCouplePhotoIds={unlockedCouplePhotoIds}
              unlockingCouplePhotoId={unlockingCouplePhotoId}
              onUnlockPhoto={handleOpenPhotoPaywall}
              onUnlockVoice={handleOpenVoicePaywall}
              onPlayProVoice={handleRequestVoiceNote}
              isGeneratingVoice={isRequestingVoiceNote}
            />
          </KeyboardGestureArea>

          <KeyboardStickyView
            offset={{ closed: 0 }}
            pointerEvents="box-none"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 20,
            }}
          >
            <ChatForm
              composerRef={composerRef}
              onComposerLayout={onComposerLayout}
              composerHeight={composerHeight}
              onComposerHeightChange={setComposerHeight}
              onKeyboardHeightChange={setKeyboardHeight}
              blurTrigger={blurTrigger}
              isKeyboardOpen={isKeyboardOpen}
              showScrollToBottom={showScrollToBottom}
              hasUnseenMessages={hasUnseenMessages}
              message={message}
              onChangeMessage={setMessage}
              onSend={handleSend}
              onScrollToBottom={() => scrollToBottom(true)}
              onStopResponse={handleStopResponse}
              isResponseStreaming={isResponseStreaming}
              isSending={isSending}
              isRequestingImage={isRequestingImage}
              isGeneratingCouplePhoto={isGeneratingPhoto}
              isRevealingThought={isRevealingThought}
              isRequestingVoiceNote={isRequestingVoiceNote}
              onOpenImageSheet={handleOpenImageSheet}
              onOpenCouplePhotoSheet={() => handleOpenCouplePhotoSheet()}
              onOpenStorySheet={handleOpenStorySheet}
              onRevealInnerThought={handleRevealInnerThought}
              onOpenGamesSheet={handleOpenGamesSheet}
              onOpenGiftsSheet={handleOpenGiftsSheet}
              onRequestVoiceNote={handleRequestVoiceNote}
              onOpenTopicsSheet={handleOpenTopicsSheet}
              onOpenSuggestionsSheet={handleOpenSuggestionsSheet}
              freeMessagesRemaining={freeMessagesTotalRemaining}
              onPressUpgrade={handleOpenCreditsModal}
              isChatLocked={isChatLocked}
              companionName={profile?.name}
              hasLockedTeasers={hasLockedTeasers}
              onPressUnlockChat={handleOpenLockedChatPaywall}
            />
          </KeyboardStickyView>
        </View>
      </View>

      {/* Image Request Sheet */}
      <ImageRequestSheet
        isOpen={isImageSheetOpen}
        onClose={() => setIsImageSheetOpen(false)}
        onSubmit={handleImageRequest}
        onBuyCredits={handleOpenBuyCredits}
        isLoading={isRequestingImage}
        credits={credits}
        companionAvatarUrl={profile?.avatarUrl}
      />

      {/* Message Actions Sheet */}
      <MessageActionsSheet
        isOpen={isMessageActionsOpen}
        onClose={() => setIsMessageActionsOpen(false)}
        onDelete={handleDeleteMessage}
      />

      {/* Topics Sheet */}
      <TopicsSheet
        isOpen={isTopicsSheetOpen}
        onClose={() => setIsTopicsSheetOpen(false)}
        onSelectTopic={handleTopicSelect}
      />

      {/* Suggestions Sheet */}
      <SuggestionsSheet
        isOpen={isSuggestionsSheetOpen}
        onClose={() => setIsSuggestionsSheetOpen(false)}
        onSelectSuggestion={handleSuggestionSelect}
        liveSuggestions={replySuggestions}
        isLoading={isLoadingSuggestions}
        onRefresh={handleRefreshSuggestions}
      />

      {/* Memories, Bond, Album & Diary Sheet */}
      <MemoriesSheet
        isOpen={isMemoriesSheetOpen}
        onClose={() => setIsMemoriesSheetOpen(false)}
        companionName={profile?.name ?? t("chat.thisAi")}
        companionAvatarUrl={profile?.avatarUrl}
        engagement={engagement}
        couplePhotos={couplePhotos}
        onOpenCouplePhotoSheet={() => {
          setIsMemoriesSheetOpen(false);
          handleOpenCouplePhotoSheet();
        }}
        onAddMemory={addMemory}
        onDeleteMemory={deleteMemory}
        onGenerateDiary={generateDiaryEntry}
        onSubscribe={() => {
          setIsMemoriesSheetOpen(false);
          handleOpenCreditsModal();
        }}
      />

      {/* Interactive Story Dates Sheet */}
      <StoryScenariosSheet
        isOpen={isStorySheetOpen}
        onClose={() => setIsStorySheetOpen(false)}
        scenarios={storyScenarios}
        activeScenarioId={engagement?.activeScenario?.id}
        isPremium={isPremium}
        isStartingScenario={isStartingScenario}
        onSelectScenario={handleStartScenario}
        onEndScenario={handleEndScenario}
      />

      {/* Interactive Mini-Games Sheet */}
      <MiniGamesSheet
        isOpen={isMiniGamesSheetOpen}
        onClose={() => setIsMiniGamesSheetOpen(false)}
        companionName={profile?.name ?? t("chat.thisAi")}
        companionAvatarUrl={profile?.avatarUrl}
        isPremium={isPremium}
        credits={credits}
        freeGamesRemainingToday={freeGamesRemainingToday}
        games={miniGames}
        isStartingGame={isStartingGame}
        onStartGame={handleStartMiniGame}
        onCompleteGame={handleCompleteMiniGame}
        onSendTruthOrDareToChat={handleSendTruthOrDareToChat}
        onBuyCredits={() => {
          setIsMiniGamesSheetOpen(false);
          handleOpenBuyCredits();
        }}
        onSubscribe={() => {
          setIsMiniGamesSheetOpen(false);
          handleOpenCreditsModal();
        }}
      />

      {/* Virtual Gift Store Sheet */}
      <GiftStoreSheet
        isOpen={isGiftStoreSheetOpen}
        onClose={() => setIsGiftStoreSheetOpen(false)}
        companionName={profile?.name ?? t("chat.thisAi")}
        companionAvatarUrl={profile?.avatarUrl}
        isPremium={isPremium}
        credits={credits}
        gifts={giftCatalog}
        isSendingGift={isSendingGift}
        onSendGift={handleSendGift}
        onBuyCredits={() => {
          setIsGiftStoreSheetOpen(false);
          handleOpenBuyCredits();
        }}
        onSubscribe={() => {
          setIsGiftStoreSheetOpen(false);
          handleOpenCreditsModal();
        }}
      />

      {/* Couple Photo Sheet */}
      <CouplePhotoSheet
        isOpen={isCouplePhotoSheetOpen}
        onClose={() => setIsCouplePhotoSheetOpen(false)}
        companionName={profile?.name ?? t("chat.thisAi")}
        companionAvatarUrl={profile?.avatarUrl}
        hasSelfie={hasSelfie}
        selfieUrl={selfieUrl}
        isPremium={isPremium}
        credits={credits}
        hasFreeFirstPhoto={hasFreeFirstPhoto}
        hasFreeWeeklyProPhoto={hasFreeWeeklyProPhoto}
        effectiveCost={couplePhotoCost}
        scenes={coupleScenes}
        initialSceneId={couplePhotoInitialSceneId}
        isUploadingSelfie={isUploadingSelfie}
        isGeneratingPhoto={isGeneratingPhoto}
        onPickSelfie={pickAndUploadSelfie}
        onDeleteSelfie={deleteUserSelfie}
        onGeneratePhoto={handleGenerateCouplePhoto}
        onBuyCredits={() => {
          setIsCouplePhotoSheetOpen(false);
          handleOpenBuyCredits();
        }}
        onSubscribe={() => {
          setIsCouplePhotoSheetOpen(false);
          handleOpenCreditsModal();
        }}
      />

      <LanguageSheet
        variant="chat"
        isOpen={isChatLanguageOpen}
        onOpenChange={setIsChatLanguageOpen}
      />

      <VideoDurationSheet
        isOpen={isVideoDurationOpen}
        onOpenChange={setIsVideoDurationOpen}
      />

      <OnboardingPaywallSheet
        isOpen={isOnboardingPaywallOpen}
        onClose={closeOnboardingPaywall}
        companionName={profile?.name ?? t("chat.thisAi")}
        companionAvatarUrl={profile?.avatarUrl}
        isUnlocking={isUnlockingPro}
        onUnlockPro={() => void handleUnlockPro()}
        freeMessageCount={freeMessagesTotalRemaining ?? 0}
      />

      <ChatPaywallSheet
        isOpen={chatPaywallReason !== null}
        onClose={closeChatPaywall}
        reason={chatPaywallReason ?? "locked_chat"}
        companionName={profile?.name ?? t("chat.thisAi")}
        companionAvatarUrl={profile?.avatarUrl}
        teaserImageUrl={teaserImageUrl}
        showCreditsOption={chatPaywallReason === "thought"}
        isUnlocking={isUnlockingPro}
        onSubscribe={() => void handleUnlockPro()}
        onBuyCredits={handleBuyCreditsInstead}
      />
    </SafeAreaView>
  );
}
