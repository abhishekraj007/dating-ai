import {
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from "react-native";
import type { RefObject } from "react";
import { KeyboardComposer } from "@launchhq/react-native-keyboard-composer";
import { Button, Spinner, useThemeColor } from "heroui-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BookHeart,
  Camera,
  ChevronDown,
  Gamepad2,
  Gift,
  Lightbulb,
  MessageSquare,
  Mic,
  Sparkles,
  Users,
} from "lucide-react-native";
import { useTranslation } from "@/hooks/use-translation";
import { useColorScheme } from "@/lib/use-color-scheme";
import { FreeMessagesPill } from "./free-messages-pill";
import { LockedChatBar } from "./locked-chat-bar";

export const KEYBOARD_GAP = 8;
const MIN_BOTTOM_PADDING = 16;

function useComposerGradientColors(backgroundColor: string) {
  const { isDarkColorScheme } = useColorScheme();

  if (backgroundColor.startsWith("#")) {
    return [
      `${backgroundColor}00`,
      `${backgroundColor}CC`,
      backgroundColor,
    ] as const;
  }

  return isDarkColorScheme
    ? (["rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0.82)", "rgb(0, 0, 0)"] as const)
    : ([
        "rgba(255, 255, 255, 0)",
        "rgba(255, 255, 255, 0.82)",
        "rgb(255, 255, 255)",
      ] as const);
}

interface ChatFormProps {
  composerRef: RefObject<View | null>;
  onComposerLayout: (event: LayoutChangeEvent) => void;
  composerHeight: number;
  onComposerHeightChange: (height: number) => void;
  onKeyboardHeightChange: (height: number) => void;
  blurTrigger: number;
  isKeyboardOpen: boolean;
  showScrollToBottom: boolean;
  hasUnseenMessages: boolean;
  message: string;
  onChangeMessage: (text: string) => void;
  onSend: (text: string) => void;
  onScrollToBottom: () => void;
  onStopResponse: () => void;
  isResponseStreaming: boolean;
  isSending: boolean;
  isRequestingImage: boolean;
  isGeneratingCouplePhoto?: boolean;
  isRevealingThought?: boolean;
  isRequestingVoiceNote?: boolean;
  onOpenImageSheet: () => void;
  onOpenCouplePhotoSheet: () => void;
  onOpenStorySheet: () => void;
  onRevealInnerThought: () => void;
  onOpenGamesSheet: () => void;
  onOpenGiftsSheet: () => void;
  onRequestVoiceNote: () => void;
  onOpenTopicsSheet: () => void;
  onOpenSuggestionsSheet: () => void;
  freeMessagesRemaining?: number | null;
  onPressUpgrade?: () => void;
  isChatLocked?: boolean;
  companionName?: string;
  hasLockedTeasers?: boolean;
  onPressUnlockChat?: () => void;
}

export function ChatForm({
  composerRef,
  onComposerLayout,
  composerHeight,
  onComposerHeightChange,
  onKeyboardHeightChange,
  blurTrigger,
  isKeyboardOpen,
  showScrollToBottom,
  hasUnseenMessages,
  message,
  onChangeMessage,
  onSend,
  onScrollToBottom,
  onStopResponse,
  isResponseStreaming,
  isSending,
  isRequestingImage,
  isGeneratingCouplePhoto = false,
  isRevealingThought = false,
  isRequestingVoiceNote = false,
  onOpenImageSheet,
  onOpenCouplePhotoSheet,
  onOpenStorySheet,
  onRevealInnerThought,
  onOpenGamesSheet,
  onOpenGiftsSheet,
  onRequestVoiceNote,
  onOpenTopicsSheet,
  onOpenSuggestionsSheet,
  freeMessagesRemaining = null,
  onPressUpgrade,
  isChatLocked = false,
  companionName,
  hasLockedTeasers = false,
  onPressUnlockChat,
}: ChatFormProps) {
  const { t } = useTranslation();
  const { bottom: safeAreaBottom } = useSafeAreaInsets();
  const foregroundColor = useThemeColor("foreground");
  const foregroundColorMuted = useThemeColor("muted");
  const backgroundColor = useThemeColor("background");
  const composerGradientColors = useComposerGradientColors(backgroundColor);
  const actionButtonColor = "text-foreground font-medium";
  const bottomOverlayInset = isKeyboardOpen
    ? 0
    : Math.max(safeAreaBottom, MIN_BOTTOM_PADDING);

  if (isChatLocked && onPressUnlockChat) {
    return (
      <View
        pointerEvents="auto"
        ref={composerRef}
        onLayout={onComposerLayout}
        style={styles.container}
      >
        <LockedChatBar
          companionName={companionName ?? t("chat.thisAi")}
          hasTeasers={hasLockedTeasers}
          onPressUnlock={onPressUnlockChat}
          bottomInset={bottomOverlayInset}
        />
      </View>
    );
  }

  return (
    <View
      pointerEvents="box-none"
      ref={composerRef}
      onLayout={onComposerLayout}
      style={styles.container}
    >
      {showScrollToBottom ? (
        <View pointerEvents="box-none" style={styles.scrollToBottomContainer}>
          <Button
            variant="secondary"
            size="sm"
            isIconOnly
            onPress={onScrollToBottom}
            className="rounded-full"
            style={styles.scrollToBottomButton}
            accessibilityLabel="Jump to latest message"
          >
            <ChevronDown size={18} color={foregroundColor} />
            {hasUnseenMessages ? (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-pink-500"
              />
            ) : null}
          </Button>
        </View>
      ) : null}
      <LinearGradient
        pointerEvents="box-none"
        colors={composerGradientColors}
        locations={[0, 0.35, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[styles.composerGradient, { paddingBottom: bottomOverlayInset }]}
      >
        <View pointerEvents="auto">
          {freeMessagesRemaining !== null &&
          freeMessagesRemaining <= 5 &&
          onPressUpgrade ? (
            <FreeMessagesPill
              remaining={freeMessagesRemaining}
              onPress={onPressUpgrade}
            />
          ) : null}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            nestedScrollEnabled
            contentContainerStyle={styles.actionsContent}
          >
            <Button
              variant="secondary"
              size="sm"
              onPress={onOpenImageSheet}
              isDisabled={isRequestingImage}
            >
              {isRequestingImage ? (
                <Spinner size="sm" color={foregroundColor} />
              ) : (
                <Camera size={16} color={foregroundColorMuted} />
              )}
              <Button.Label className={actionButtonColor}>
                {t("chat.selfie")}
              </Button.Label>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onPress={onOpenCouplePhotoSheet}
              isDisabled={isGeneratingCouplePhoto || isSending}
            >
              {isGeneratingCouplePhoto ? (
                <Spinner size="sm" color={foregroundColor} />
              ) : (
                <Users size={15} color={foregroundColorMuted} />
              )}
              <Button.Label className={actionButtonColor}>
                {t("chat.together")}
              </Button.Label>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onPress={onOpenStorySheet}
              isDisabled={isSending}
            >
              <BookHeart size={15} color={foregroundColorMuted} />
              <Button.Label className={actionButtonColor}>
                {t("chat.dates")}
              </Button.Label>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onPress={onRevealInnerThought}
              isDisabled={isRevealingThought || isSending}
            >
              {isRevealingThought ? (
                <Spinner size="sm" color={foregroundColor} />
              ) : (
                <Sparkles size={15} color={foregroundColorMuted} />
              )}
              <Button.Label className={actionButtonColor}>
                {t("chat.thoughts")}
              </Button.Label>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onPress={onOpenGamesSheet}
              isDisabled={isSending}
            >
              <Gamepad2 size={15} color={foregroundColorMuted} />
              <Button.Label className={actionButtonColor}>
                {t("chat.games")}
              </Button.Label>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onPress={onOpenGiftsSheet}
              isDisabled={isSending}
            >
              <Gift size={15} color={foregroundColorMuted} />
              <Button.Label className={actionButtonColor}>
                {t("chat.gifts")}
              </Button.Label>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onPress={onRequestVoiceNote}
              isDisabled={isRequestingVoiceNote || isSending}
            >
              {isRequestingVoiceNote ? (
                <Spinner size="sm" color={foregroundColor} />
              ) : (
                <Mic size={15} color={foregroundColorMuted} />
              )}
              <Button.Label className={actionButtonColor}>
                {t("chat.voice")}
              </Button.Label>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onPress={onOpenTopicsSheet}
              isDisabled={isSending}
            >
              <MessageSquare size={15} color={foregroundColorMuted} />
              <Button.Label className={actionButtonColor}>
                {t("chat.topic")}
              </Button.Label>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onPress={onOpenSuggestionsSheet}
              isDisabled={isSending}
            >
              <Lightbulb size={15} color={foregroundColorMuted} />
              <Button.Label className={actionButtonColor}>
                {t("chat.suggestion")}
              </Button.Label>
            </Button>
          </ScrollView>
          <View style={styles.composerRow}>
            <View
              style={[
                styles.composerWrapper,
                { height: composerHeight, flex: 1 },
              ]}
            >
              <KeyboardComposer
                text={message}
                placeholder={t("chat.typeMessage")}
                onSend={onSend}
                onStop={onStopResponse}
                onChangeText={onChangeMessage}
                onHeightChange={onComposerHeightChange}
                onKeyboardHeightChange={onKeyboardHeightChange}
                isStreaming={isResponseStreaming}
                blurTrigger={blurTrigger}
                editable={!isSending}
                minHeight={48}
                maxHeight={120}
              />
            </View>
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
  composerGradient: {
    paddingTop: 16,
  },
  scrollToBottomContainer: {
    position: "absolute",
    right: 16,
    top: -28,
    zIndex: 10,
  },
  scrollToBottomButton: {
    width: 32,
    height: 32,
  },
  actionsContent: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 8,
    alignItems: "center",
  },
  composerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 8,
  },
  composerWrapper: {
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "transparent",
  },
});
