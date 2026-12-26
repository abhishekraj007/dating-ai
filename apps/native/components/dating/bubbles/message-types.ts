// Shared types for message bubbles

export interface QuizQuestionData {
  type: "quiz_question";
  question: string;
  options: string[];
  correctIndex: number;
  message?: string;
}

export interface QuizAnswerResultData {
  type: "quiz_answer_result";
  isCorrect: boolean;
  explanation?: string;
  message?: string;
}

export interface QuizStartData {
  type: "quiz_start";
  message?: string;
}

export interface QuizEndData {
  type: "quiz_end" | "quiz_answer_check";
  message?: string;
}

export interface ImageRequestData {
  type: "image_request";
  description?: string;
  message?: string;
  prompt?: string;
  requestId?: string;
  styleOptions?: {
    hairstyle?: string;
    clothing?: string;
    scene?: string;
    description?: string;
  };
}

export interface ImageResponseData {
  type: "image_response";
  requestId?: string;
  imageUrl?: string;
  imageKey?: string;
  prompt?: string;
}

export interface ImageProcessingData {
  type: "image_processing";
  requestId?: string;
  prompt?: string;
}

export interface ImageFailedData {
  type: "image_failed";
  requestId?: string;
  message?: string;
}

export interface ChatErrorData {
  type: "chat_error";
  code?: "rate_limited" | "generation_failed";
  promptMessageId?: string;
  retryable?: boolean;
  message?: string;
}

export interface VideoRequestData {
  type: "video_request";
  description?: string;
  message?: string;
  prompt?: string;
  requestId?: string;
  styleOptions?: {
    hairstyle?: string;
    clothing?: string;
    scene?: string;
    description?: string;
  };
}

export interface VideoResponseData {
  type: "video_response";
  requestId?: string;
  videoUrl?: string;
  videoKey?: string;
  posterUrl?: string;
  posterKey?: string;
  prompt?: string;
}

export interface VideoProcessingData {
  type: "video_processing";
  requestId?: string;
  prompt?: string;
}

export interface VideoFailedData {
  type: "video_failed";
  requestId?: string;
  message?: string;
}

export interface CreditsRequiredData {
  type: "credits_required";
  action?: "image_request" | "video_request" | string;
  requiredCredits?: number;
  currentCredits?: number;
  message?: string;
}

export interface InnerThoughtData {
  type: "inner_thought";
  mood: string;
  thought: string;
}

export interface LevelUpData {
  type: "level_up";
  level: number;
  stageName: string;
  bonusCredits?: number;
}

export interface StoryStartData {
  type: "story_start";
  scenarioId: string;
  title: string;
  vibe?: string;
  summary?: string;
}

export interface VoiceNoteData {
  type: "voice_note";
  audioKey: string;
  transcript: string;
  durationSec: number;
}

export interface GiftSentData {
  type: "gift_sent";
  giftId: string;
  giftName: string;
  bondXp: number;
  creditsSpent: number;
  icon?: string;
}

export interface GameResultData {
  type: "game_result";
  gameType: string;
  title: string;
  scoreLabel: string;
  summary: string;
  bondXp: number;
}

export interface CouplePhotoData {
  type: "couple_photo";
  photoId: string;
  imageKey: string;
  sceneId: string;
  sceneTitle: string;
  isLocked: boolean;
  unlockCost: number;
  bondXp: number;
}

export interface CouplePhotoInviteData {
  type: "couple_photo_invite";
  sceneId: string;
  sceneTitle: string;
  pitch: string;
}

export interface CouplePhotoProcessingData {
  type: "couple_photo_processing";
}

export interface TeaserPhotoData {
  type: "teaser_photo";
  profileId: string;
  imageKey: string;
  caption?: string;
}

export interface TeaserVoiceData {
  type: "teaser_voice";
  durationSec: number;
  previewText?: string;
  label?: string;
}

export type StructuredContent =
  | QuizQuestionData
  | QuizAnswerResultData
  | QuizStartData
  | QuizEndData
  | ImageRequestData
  | ImageResponseData
  | ImageProcessingData
  | ImageFailedData
  | VideoRequestData
  | VideoResponseData
  | VideoProcessingData
  | VideoFailedData
  | ChatErrorData
  | CreditsRequiredData
  | InnerThoughtData
  | LevelUpData
  | StoryStartData
  | VoiceNoteData
  | GiftSentData
  | GameResultData
  | CouplePhotoData
  | CouplePhotoInviteData
  | CouplePhotoProcessingData
  | TeaserPhotoData
  | TeaserVoiceData
  | { type: string; message?: string };

// Shared props for AI bubble components
export interface AIBubbleProps {
  avatarUrl?: string | null;
  profileName?: string;
  time: string;
}

/**
 * Parse structured content from message string.
 * Returns null if not valid JSON or missing type field.
 */
export function parseStructuredContent(
  content: string,
): StructuredContent | null {
  try {
    const parsed = JSON.parse(content);
    if (parsed && typeof parsed === "object" && parsed.type) {
      return parsed as StructuredContent;
    }
  } catch {
    // Not JSON
  }
  return null;
}
