/**
 * Dating AI App - Credits Pricing
 */

export const CREDITS_PRICING = {
  // Chat features
  TEXT_MESSAGE: 1,
  VOICE_MESSAGE: 2,
  QUIZ_INTERACTION: 1,
  TOPIC_INTERACTION: 1,

  // Image generation
  CUSTOM_SELFIE: 5,
  CUSTOM_VIDEO: 200,
  AI_CHARACTER_CREATION: 10, // For generating profile images

  // Free tier limits & engagement rewards
  FREE_TRIAL_CREDITS: 0, // Credits given to new users
  ONBOARDING_FREE_MESSAGES: 0, // Hard paywall before first chat message
  DAILY_FREE_MESSAGES: 0, // Free users must subscribe to chat
  PAID_CREDIT_CHAT_THRESHOLD: 50, // Allows legacy/paid credit-pack buyers to chat
  DAILY_CHECKIN_MIN_CREDITS: 3,
  DAILY_CHECKIN_MAX_CREDITS: 10,
  DAILY_CHECKIN_FREE_CREDITS: 1, // Flat check-in reward for free users
  INNER_THOUGHT_COST: 2,
  LEVEL_UP_BONUS_CREDITS: 5,
  LEVEL_UP_BONUS_FREE_CREDITS: 1,
  TEASER_PHOTO_TRIGGER_MESSAGE_COUNT: 3, // Blurred teaser photo after Nth message

  // Mini-games, voice notes, virtual gifts & daily missions
  MINI_GAME_COST: 2,
  COMPATIBILITY_GAME_COST: 3,
  VOICE_NOTE_COST: 2,
  PRO_GIFT_DISCOUNT_PERCENT: 20,
  DAILY_MISSION_REWARD: 2,
  DAILY_DEEP_MISSION_REWARD: 3,
  DAILY_ALL_MISSIONS_BONUS: 5,
  DAILY_MISSION_FREE_REWARD: 1,
  DAILY_ALL_MISSIONS_FREE_BONUS: 2,

  // Couple photos
  COUPLE_PHOTO_COST: 10,
  COUPLE_PHOTO_PRO_COST: 8,
  COUPLE_PHOTO_BOND_XP: 8,
} as const;

export type CreditAction = keyof typeof CREDITS_PRICING;

