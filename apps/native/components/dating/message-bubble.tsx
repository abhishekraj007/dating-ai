import { format } from "date-fns";
import {
  parseStructuredContent,
  type QuizQuestionData,
  type QuizAnswerResultData,
  type ImageRequestData,
  type ImageResponseData,
  type ImageProcessingData,
  type ImageFailedData,
  type VideoRequestData,
  type VideoResponseData,
  type VideoProcessingData,
  type VideoFailedData,
  type ChatErrorData,
  type CreditsRequiredData,
  type InnerThoughtData,
  type LevelUpData,
  type StoryStartData,
  type VoiceNoteData,
  type GiftSentData,
  type GameResultData,
  type CouplePhotoData,
  type CouplePhotoInviteData,
  type TeaserPhotoData,
  type TeaserVoiceData,
} from "./bubbles";
import type { Id } from "@dating-ai/backend/convex/_generated/dataModel";
import { QuizQuestionBubble } from "./bubbles/QuizQuestionBubble";
import { QuizResultBubble } from "./bubbles/QuizResultBubble";
import { QuizStartBubble } from "./bubbles/QuizStartBubble";
import { ChatErrorBubble } from "./bubbles/ChatErrorBubble";
import { CreditsRequiredBubble } from "./bubbles/CreditsRequiredBubble";
import { InnerThoughtBubble } from "./bubbles/InnerThoughtBubble";
import { LevelUpBubble } from "./bubbles/LevelUpBubble";
import { StoryStartBubble } from "./bubbles/StoryStartBubble";
import { VoiceNoteBubble } from "./bubbles/VoiceNoteBubble";
import { GiftBubble } from "./bubbles/GiftBubble";
import { GameResultBubble } from "./bubbles/GameResultBubble";
import {
  CouplePhotoBubble,
  CouplePhotoProcessingBubble,
} from "./bubbles/CouplePhotoBubble";
import { CouplePhotoInviteBubble } from "./bubbles/CouplePhotoInviteBubble";
import { TeaserPhotoBubble } from "./bubbles/TeaserPhotoBubble";
import { TeaserVoiceBubble } from "./bubbles/TeaserVoiceBubble";
import {
  ImageResponseBubble,
  ImageProcessingBubble,
  ImageFailedBubble,
} from "./bubbles/ImageBubble";
import {
  VideoResponseBubble,
  VideoProcessingBubble,
  VideoFailedBubble,
} from "./bubbles/VideoBubble";
import {
  AITextBubble,
  UserTextBubble,
  UserImageRequestBubble,
  UserVideoRequestBubble,
} from "./bubbles/TextBubble";

interface MessageBubbleProps {
  content: string;
  isUser: boolean;
  timestamp: number;
  avatarUrl?: string | null;
  profileName?: string;
  isQuizActive?: boolean;
  onQuizAnswer?: (answer: string) => void;
  onEndQuiz?: () => void;
  onRetryChatError?: (promptMessageId: string) => void;
  isRetrying?: boolean;
  isStreaming?: boolean;
  onBuyCredits?: () => void;
  onSubscribe?: () => void;
  onLongPress?: () => void;
  onAcceptCoupleInvite?: (sceneId: string) => void;
  onUnlockCouplePhoto?: (photoId: Id<"couplePhotos">) => void;
  unlockedCouplePhotoIds?: ReadonlySet<string>;
  unlockingCouplePhotoId?: string | null;
  onUnlockPhoto?: () => void;
  onUnlockVoice?: () => void;
  onPlayProVoice?: () => void;
  isGeneratingVoice?: boolean;
}

/**
 * Message bubble router - delegates to specialized bubble components.
 * Keeps this file small and maintainable.
 */
export const MessageBubble = ({
  content,
  isUser,
  timestamp,
  avatarUrl,
  profileName,
  isQuizActive = false,
  onQuizAnswer,
  onEndQuiz,
  onRetryChatError,
  isRetrying = false,
  isStreaming = false,
  onBuyCredits,
  onSubscribe,
  onLongPress,
  onAcceptCoupleInvite,
  onUnlockCouplePhoto,
  unlockedCouplePhotoIds,
  unlockingCouplePhotoId,
  onUnlockPhoto,
  onUnlockVoice,
  onPlayProVoice,
  isGeneratingVoice,
}: MessageBubbleProps) => {
  const time = format(new Date(timestamp), "HH:mm");
  const bubbleProps = { avatarUrl, profileName, time };
  const structuredContent =
    !isUser && isStreaming ? null : parseStructuredContent(content);

  // User messages
  if (isUser) {
    if (structuredContent?.type === "video_request") {
      return (
        <UserVideoRequestBubble
          data={structuredContent as VideoRequestData}
          time={time}
          onLongPress={onLongPress}
        />
      );
    }
    if (structuredContent?.type === "image_request") {
      return (
        <UserImageRequestBubble
          data={structuredContent as ImageRequestData}
          time={time}
          onLongPress={onLongPress}
        />
      );
    }
    return (
      <UserTextBubble content={content} time={time} onLongPress={onLongPress} />
    );
  }

  // AI structured messages
  if (structuredContent) {
    switch (structuredContent.type) {
      case "quiz_question":
        return (
          <QuizQuestionBubble
            data={structuredContent as QuizQuestionData}
            isActive={isQuizActive}
            onAnswer={onQuizAnswer}
            onEndQuiz={onEndQuiz}
            {...bubbleProps}
          />
        );

      case "quiz_answer_result":
        return (
          <QuizResultBubble
            data={structuredContent as QuizAnswerResultData}
            {...bubbleProps}
          />
        );

      case "quiz_start":
        return (
          <QuizStartBubble
            message={structuredContent.message}
            {...bubbleProps}
          />
        );

      case "quiz_end":
      case "quiz_answer_check":
        return (
          <AITextBubble
            content={structuredContent.message || content}
            {...bubbleProps}
          />
        );

      case "video_request":
        return (
          <AITextBubble
            content={
              (structuredContent as VideoRequestData).message ||
              "Let me send you a video..."
            }
            {...bubbleProps}
          />
        );

      case "video_processing":
        return (
          <VideoProcessingBubble
            data={structuredContent as VideoProcessingData}
            {...bubbleProps}
          />
        );

      case "video_failed":
        return (
          <VideoFailedBubble
            data={structuredContent as VideoFailedData}
            {...bubbleProps}
          />
        );

      case "video_response":
        return (
          <VideoResponseBubble
            data={structuredContent as VideoResponseData}
            {...bubbleProps}
          />
        );

      case "image_request":
        return (
          <AITextBubble
            content={
              (structuredContent as ImageRequestData).message ||
              "Let me send you a photo..."
            }
            {...bubbleProps}
          />
        );

      case "image_processing":
        return (
          <ImageProcessingBubble
            data={structuredContent as ImageProcessingData}
            {...bubbleProps}
          />
        );

      case "image_failed":
        return (
          <ImageFailedBubble
            data={structuredContent as ImageFailedData}
            {...bubbleProps}
          />
        );

      case "image_response":
        return (
          <ImageResponseBubble
            data={structuredContent as ImageResponseData}
            {...bubbleProps}
          />
        );

      case "chat_error":
        return (
          <ChatErrorBubble
            data={structuredContent as ChatErrorData}
            onRetry={onRetryChatError}
            isRetrying={isRetrying}
            {...bubbleProps}
          />
        );

      case "credits_required":
        return (
          <CreditsRequiredBubble
            data={structuredContent as CreditsRequiredData}
            onBuyCredits={onBuyCredits}
            onSubscribe={onSubscribe}
            {...bubbleProps}
          />
        );

      case "inner_thought":
        return (
          <InnerThoughtBubble
            data={structuredContent as InnerThoughtData}
            {...bubbleProps}
          />
        );

      case "level_up":
        return <LevelUpBubble data={structuredContent as LevelUpData} />;

      case "story_start":
        return <StoryStartBubble data={structuredContent as StoryStartData} />;

      case "voice_note":
        return (
          <VoiceNoteBubble
            data={structuredContent as VoiceNoteData}
            {...bubbleProps}
          />
        );

      case "gift_sent":
        return <GiftBubble data={structuredContent as GiftSentData} />;

      case "game_result":
        return <GameResultBubble data={structuredContent as GameResultData} />;

      case "couple_photo": {
        const photoData = structuredContent as CouplePhotoData;
        return (
          <CouplePhotoBubble
            data={photoData}
            companionName={profileName}
            isUnlockedInAlbum={unlockedCouplePhotoIds?.has(photoData.photoId)}
            isUnlocking={unlockingCouplePhotoId === photoData.photoId}
            onUnlockPhoto={onUnlockCouplePhoto}
            {...bubbleProps}
          />
        );
      }

      case "couple_photo_processing":
        return <CouplePhotoProcessingBubble {...bubbleProps} />;

      case "teaser_photo":
        return (
          <TeaserPhotoBubble
            data={structuredContent as TeaserPhotoData}
            onUnlock={onUnlockPhoto}
            {...bubbleProps}
          />
        );

      case "teaser_voice":
        return (
          <TeaserVoiceBubble
            data={structuredContent as TeaserVoiceData}
            onUnlock={onUnlockVoice}
            onPlayAsPro={onPlayProVoice}
            isGeneratingVoice={isGeneratingVoice}
            {...bubbleProps}
          />
        );

      case "couple_photo_invite":
        return (
          <CouplePhotoInviteBubble
            data={structuredContent as CouplePhotoInviteData}
            onAcceptInvite={onAcceptCoupleInvite}
          />
        );
    }
  }

  // Default: AI text message
  return (
    <AITextBubble
      content={content}
      isStreaming={isStreaming}
      {...bubbleProps}
    />
  );
};
