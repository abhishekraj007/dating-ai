// Dating AI Hooks
// Custom hooks for managing dating AI state and API calls

export {
  useAIProfiles,
  useAIProfile,
  useExploreProfiles,
} from "./useAIProfiles";
export {
  useConversations,
  useConversation,
  useConversationByProfile,
  useStartConversation,
} from "./useConversations";
export {
  useMessages,
  useSendMessage,
  useDeleteMessage,
  useClearChat,
} from "./useMessages";
export { useChatScroll } from "./useChatScroll";
export {
  useUserCreatedProfiles,
  useCreateAIProfile,
  useUpdateAIProfile,
  useArchiveAIProfile,
} from "./useUserCreatedProfiles";
export { useRequestChatImage, useRequestChatMedia } from "./useImageRequest";
export type {
  ImageRequestOptions,
  MediaRequestOptions,
  MediaRequestType,
} from "@/components/dating/image-request-sheet";
export { useCredits, CREDIT_COSTS } from "./useCredits";
export type { CreditAction } from "./useCredits";
export {
  DEFAULT_USER_PREFERENCES,
  useForYouProfiles,
  useUserPreferences,
  useEffectiveUserPreferences,
  useSavePreferences,
  useProfileInteraction,
  useLikedProfiles,
  useOnboardingStatus,
} from "./useForYou";
export type {
  GenderPreference,
  InteractionAction,
  UserPreferences,
  ForYouProfile,
} from "./useForYou";
export { useFilterOptions } from "./useFilterOptions";
export type {
  AgeRangeOption,
  GenderOption,
  ZodiacOption,
  InterestOption,
  FilterOptions,
} from "./useFilterOptions";
export { useChatScreen } from "./useChatScreen";
export { useVideoDurationPreference } from "./useVideoDurationPreference";
export {
  useEngagement,
  type ReplySuggestionItem,
  type MemoryCategory,
  type MiniGameType,
} from "./useEngagement";
export { useDailyMissions } from "./useDailyMissions";
export { useAudioPlayer } from "./useAudioPlayer";
export { useCouplePhotos } from "./useCouplePhotos";
export { useCatalogCache } from "./useCatalogCache";
