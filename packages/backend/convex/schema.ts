import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { appLanguageValidator } from "./lib/languages";

export default defineSchema({
  profile: defineTable({
    email: v.string(),
    name: v.optional(v.string()),
    authUserId: v.string(),
    credits: v.optional(v.number()),
    // Admin status - can only be set manually in database
    isAdmin: v.optional(v.boolean()),
    // Premium status - can be granted manually or via subscription
    isPremium: v.optional(v.boolean()),
    premiumGrantedBy: v.optional(
      v.union(
        v.literal("manual"), // Admin granted
        v.literal("subscription"), // From active subscription
        v.literal("lifetime"), // Lifetime access
      ),
    ),
    premiumGrantedAt: v.optional(v.number()),
    premiumExpiresAt: v.optional(v.number()), // null = lifetime/subscription-based
    dodoCustomerId: v.optional(v.string()),
    // Onboarding status
    hasCompletedOnboarding: v.optional(v.boolean()),
    // Storage quota tracking (enforced in onSyncMetadata)
    storageBytesUsed: v.optional(v.number()),
    uploadCount: v.optional(v.number()),
    // Daily free message quota & check-in streak
    dailyFreeMessagesUsed: v.optional(v.number()),
    dailyFreeMessagesDate: v.optional(v.string()),
    currentStreak: v.optional(v.number()),
    longestStreak: v.optional(v.number()),
    lastCheckInDate: v.optional(v.string()),
    // Engagement allowances (free voice note trial, daily free mini-game, selfie & couple photo allowance)
    freeVoiceNotesUsed: v.optional(v.number()),
    dailyFreeGamesUsed: v.optional(v.number()),
    dailyFreeGamesDate: v.optional(v.string()),
    userSelfieKey: v.optional(v.string()),
    userSelfieUpdatedAt: v.optional(v.number()),
    freeCouplePhotosUsed: v.optional(v.number()),
    proWeeklyCouplePhotoWeek: v.optional(v.string()),
    // Client origin telemetry (populated silently on native/web launch)
    signupPlatform: v.optional(
      v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
    ),
    lastPlatform: v.optional(
      v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
    ),
    countryCode: v.optional(v.string()),
    timezone: v.optional(v.string()),
  })
    .index("by_auth_user_id", ["authUserId"])
    .index("by_email", ["email"])
    .index("by_dodo_customer_id", ["dodoCustomerId"]),

  // User preferences for AI profile matching (from onboarding)
  userPreferences: defineTable({
    userId: v.string(), // Better Auth user ID
    appLanguage: v.optional(appLanguageValidator),
    chatLanguage: v.optional(appLanguageValidator),
    // Preferred duration in seconds for requested/generated videos (5, 10 or 15)
    videoDuration: v.optional(v.number()),
    // Gender preference
    genderPreference: v.union(
      v.literal("female"),
      v.literal("male"),
      v.literal("both"),
    ),
    // Age range preference
    ageMin: v.number(), // Default: 18
    ageMax: v.number(), // Default: 99
    // Zodiac sign preferences (empty = no preference)
    zodiacPreferences: v.array(v.string()),
    // Interest preferences for matching (empty = no preference)
    interestPreferences: v.array(v.string()),
    // Updated timestamp
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  // Profile interactions - tracks likes/skips for For You feed
  profileInteractions: defineTable({
    userId: v.string(), // Better Auth user ID
    aiProfileId: v.id("aiProfiles"),
    action: v.union(
      v.literal("like"), // Swiped right
      v.literal("skip"), // Swiped left
      v.literal("superlike"), // Future: super like feature
    ),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_and_profile", ["userId", "aiProfileId"])
    .index("by_user_and_action", ["userId", "action"]),

  // Unified subscriptions table for Polar/Dodo (web) and RevenueCat (native)
  // Single source of truth for all subscription and premium status data
  subscriptions: defineTable({
    userId: v.string(), // Better Auth user ID (stored as string)
    platform: v.union(
      v.literal("polar"),
      v.literal("revenuecat"),
      v.literal("dodo"),
    ),

    // Customer and subscription identifiers (required for tracking)
    platformCustomerId: v.string(), // Polar/Dodo/RevenueCat customer ID
    platformSubscriptionId: v.string(), // Polar/Dodo/RevenueCat subscription ID
    platformProductId: v.string(), // Product ID from platform

    // Subscription details
    status: v.union(
      v.literal("active"),
      v.literal("canceled"),
      v.literal("expired"),
      v.literal("past_due"),
      v.literal("trialing"),
    ),
    productType: v.optional(v.string()), // e.g., "monthly", "yearly" - derived from webhook

    // Customer info (denormalized for convenience)
    customerEmail: v.string(),
    customerName: v.optional(v.string()),

    // Dates
    currentPeriodStart: v.optional(v.number()),
    currentPeriodEnd: v.optional(v.number()),
    canceledAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_platform", ["userId", "platform"])
    .index("by_user_status", ["userId", "status"])
    .index("by_platform_subscription_id", ["platformSubscriptionId"])
    // Composite index for guaranteed uniqueness across platforms
    .index("by_platform_and_subscription", [
      "platform",
      "platformSubscriptionId",
    ]),

  // Orders table for tracking one-time purchases (credit purchases)
  orders: defineTable({
    userId: v.string(), // Better Auth user ID (stored as string)
    platform: v.union(
      v.literal("polar"),
      v.literal("revenuecat"),
      v.literal("dodo"),
    ),
    platformOrderId: v.string(), // Unique order ID from platform
    platformProductId: v.string(), // Product ID that was purchased
    amount: v.number(), // Credit amount purchased
    status: v.union(
      v.literal("paid"),
      v.literal("pending"),
      v.literal("failed"),
      v.literal("refunded"),
    ),
    createdAt: v.number(),
  })
    .index("by_platform_order_id", ["platformOrderId"])
    .index("by_user", ["userId"])
    .index("by_user_platform", ["userId", "platform"]),

  // Uploads table for tracking R2 uploads
  uploads: defineTable({
    key: v.string(), // R2 object key
    userId: v.string(), // Better Auth user ID
    contentType: v.string(),
    contentLength: v.number(),
    uploadedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_key", ["key"]),

  // Pending admin-initiated uploads for AI profile images.
  // Acts as a short-lived ticket: `onSyncMetadata` requires a matching row
  // before auto-patching an aiProfile record. Prevents any future hole where
  // a non-admin caller could spoof the `aiProfiles/...` key prefix.
  pendingAdminUploads: defineTable({
    key: v.string(), // R2 object key reserved for this upload
    profileId: v.id("aiProfiles"),
    type: v.union(v.literal("avatar"), v.literal("gallery")),
    adminUserId: v.string(), // Better Auth user ID of the admin who initiated
    expiresAt: v.number(), // Unix ms; rows past this are ignored and should be GC'd
  })
    .index("by_key", ["key"])
    .index("by_expires_at", ["expiresAt"]),

  // AI Profiles - pre-seeded + user-created AI characters
  aiProfiles: defineTable({
    // Required fields
    name: v.string(),
    username: v.optional(v.string()), // Unique handle like @username
    gender: v.union(v.literal("female"), v.literal("male")),
    avatarImageKey: v.optional(v.string()), // R2 key for main avatar (optional for seed data)
    isUserCreated: v.boolean(),
    visibleOn: v.optional(
      v.array(
        v.union(v.literal("web"), v.literal("ios"), v.literal("android")),
      ),
    ),
    status: v.union(
      v.literal("active"),
      v.literal("pending"),
      v.literal("archived"),
    ),
    // Optional profile fields - AI adapts if missing
    age: v.optional(v.number()),
    zodiacSign: v.optional(v.string()),
    occupation: v.optional(v.string()),
    bio: v.optional(v.string()),
    interests: v.optional(v.array(v.string())),
    personalityTraits: v.optional(v.array(v.string())),
    profileImageKeys: v.optional(v.array(v.string())), // Additional R2 keys
    relationshipGoal: v.optional(v.string()),
    mbtiType: v.optional(v.string()),
    language: v.optional(v.string()), // defaults to "en"
    location: v.optional(v.string()), // e.g. "Brooklyn, NY" or "Melbourne, AU"
    countryCode: v.optional(v.string()), // e.g. "US", "CN", "DE"
    voiceId: v.optional(v.string()), // ElevenLabs voice ID
    voiceType: v.optional(v.string()), // Voice type description (legacy)
    // Canonical ethnicity, constrained by `ETHNICITIES` in
    // `features/ai/profileGenerationData.ts`. Populated on every generation
    // path (LLM blueprint, template fallback, reference-mode vision). Used
    // for the filter-by-ethnicity discover-feed query. Optional because
    // pre-migration rows don't have it and user-created profiles may opt
    // not to declare one.
    ethnicity: v.optional(v.string()),
    // When true, profile is prioritized first in discover feeds (trending
    // bucket, newest first), then non-trending profiles by creation time.
    isTrending: v.optional(v.boolean()),
    createdAt: v.optional(v.number()), // Creation timestamp (legacy)
    createdByUserId: v.optional(v.string()), // Better Auth user ID if user-created
    // Communication style for AI responses
    communicationStyle: v.optional(
      v.object({
        tone: v.optional(v.string()), // "gen-z", "formal", "flirty", "intellectual", "casual", "sarcastic"
        responseLength: v.optional(v.string()), // "short", "medium", "long"
        usesEmojis: v.optional(v.boolean()), // Whether to use emojis frequently
        usesSlang: v.optional(v.boolean()), // Gen-Z slang, abbreviations
        flirtLevel: v.optional(v.number()), // 1-5, how flirty the responses are
      }),
    ),
  })
    .index("by_gender", ["gender"])
    .index("by_user", ["createdByUserId"])
    .index("by_status_and_gender", ["status", "gender"])
    .index("by_status_gender_trending_created", [
      "status",
      "gender",
      "isTrending",
    ])
    .index("by_status_trending_created", ["status", "isTrending"])
    .index("by_username", ["username"])
    .index("by_system_created_at", ["isUserCreated", "createdAt"])
    .index("by_system_status_created_at", [
      "isUserCreated",
      "status",
      "createdAt",
    ]),

  // Conversation metadata - links Agent threads to AI profiles
  aiConversations: defineTable({
    threadId: v.string(), // Agent component thread ID
    userId: v.string(), // Better Auth user ID
    aiProfileId: v.id("aiProfiles"),
    relationshipLevel: v.number(), // 1-5, default 1
    compatibilityScore: v.number(), // 0-100, default 60
    messageCount: v.number(), // default 0
    lastMessageAt: v.number(),
    pendingPromptMessageId: v.optional(v.union(v.string(), v.null())),
    cancelledPromptMessageIds: v.optional(v.array(v.string())),
    lastMessagePreview: v.optional(v.string()),
    lastMessageRole: v.optional(v.string()),
    profileAvatarImageKey: v.optional(v.string()), // Denormalized for convenience
    profileName: v.optional(v.string()), // Denormalized for convenience
    openingMessageStatus: v.optional(
      v.union(v.literal("pending"), v.literal("ready"), v.literal("failed")),
    ),
    freeMessagesRemaining: v.optional(v.number()),
    activeScenario: v.optional(
      v.object({
        id: v.string(),
        title: v.string(),
        setting: v.string(),
        startedAt: v.number(),
      }),
    ),
    latestInnerThought: v.optional(
      v.object({
        text: v.string(),
        mood: v.string(),
        createdAt: v.number(),
        afterMessageCount: v.number(),
      }),
    ),
    freeThoughtPeeksRemaining: v.optional(v.number()),
    lastProactiveAt: v.optional(v.number()),
    lastProactivePhotoAt: v.optional(v.number()),
    proactiveEnabled: v.optional(v.boolean()),
    hasSentTeaserPhoto: v.optional(v.boolean()),
  })
    .index("by_user", ["userId"])
    .index("by_user_and_profile", ["userId", "aiProfileId"])
    .index("by_thread", ["threadId"])
    .index("by_user_and_last_message", ["userId", "lastMessageAt"]),

  // Chat image generation requests (selfies, custom images, etc.)
  chatImages: defineTable({
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    aiProfileId: v.id("aiProfiles"),
    platform: v.optional(
      v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
    ),
    prompt: v.string(),
    styleOptions: v.optional(
      v.object({
        hairstyle: v.optional(v.string()),
        clothing: v.optional(v.string()),
        scene: v.optional(v.string()),
        description: v.optional(v.string()),
      }),
    ),
    imageKey: v.optional(v.string()), // R2 key when complete
    responseMessageId: v.optional(v.string()),
    status: v.union(
      v.literal("pending"),
      v.literal("processing"),
      v.literal("completed"),
      v.literal("failed"),
    ),
    replicateJobId: v.optional(v.string()),
    errorMessage: v.optional(v.string()),
    creditsCharged: v.number(),
  })
    .index("by_conversation", ["conversationId"])
    .index("by_conversation_and_status", ["conversationId", "status"])
    .index("by_user", ["userId"])
    .index("by_status", ["status"])
    .index("by_image_key", ["imageKey"]),

  // Chat video generation requests
  chatVideos: defineTable({
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    aiProfileId: v.id("aiProfiles"),
    platform: v.optional(
      v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
    ),
    prompt: v.string(),
    styleOptions: v.optional(
      v.object({
        hairstyle: v.optional(v.string()),
        clothing: v.optional(v.string()),
        scene: v.optional(v.string()),
        description: v.optional(v.string()),
        duration: v.optional(v.number()),
      }),
    ),
    videoKey: v.optional(v.string()),
    posterKey: v.optional(v.string()),
    responseMessageId: v.optional(v.string()),
    status: v.union(
      v.literal("pending"),
      v.literal("processing"),
      v.literal("completed"),
      v.literal("failed"),
    ),
    replicateJobId: v.optional(v.string()),
    errorMessage: v.optional(v.string()),
    creditsCharged: v.number(),
  })
    .index("by_conversation", ["conversationId"])
    .index("by_conversation_and_status", ["conversationId", "status"])
    .index("by_user", ["userId"])
    .index("by_status", ["status"])
    .index("by_video_key", ["videoKey"])
    .index("by_poster_key", ["posterKey"]),

  // System AI profile generation jobs (manual + cron)
  profileGenerationJobs: defineTable({
    source: v.union(v.literal("manual"), v.literal("cron")),
    status: v.union(
      v.literal("queued"),
      v.literal("processing"),
      v.literal("awaiting_avatar_approval"),
      v.literal("completed"),
      v.literal("failed"),
      v.literal("cancelled"),
    ),
    triggeredByUserId: v.optional(v.string()),
    preferredGender: v.optional(
      v.union(v.literal("female"), v.literal("male")),
    ),
    preferredOccupation: v.optional(v.string()),
    preferredInterests: v.optional(v.array(v.string())),
    // Manual/reference-mode inputs preserved on the job row so that
    // retry + avatar regeneration can reuse them without the caller.
    preferredLocation: v.optional(v.string()),
    // Preferred ethnicity constraint (see `ETHNICITIES` in
    // `features/ai/profileGenerationData.ts`). Admin sets this explicitly
    // on manual runs; cron passes a round-robin value; reference mode
    // passes the vision model's enum pick.
    ethnicity: v.optional(v.string()),
    // DEPRECATED: legacy field name for `ethnicity`. Kept so in-flight job
    // rows from before the rename still validate. Safe to remove in a
    // follow-up deploy ~24h after this one (the cleanup cron sweeps old
    // job rows every 24h).
    culturalBackground: v.optional(v.string()),
    referenceSubjectDescriptor: v.optional(v.string()),
    referenceImageUrl: v.optional(v.string()),
    imageModel: v.optional(v.string()),
    isTrending: v.optional(v.boolean()),
    appearanceOverrides: v.optional(
      v.object({
        skinTone: v.optional(v.string()),
        hairColor: v.optional(v.string()),
        hairStyle: v.optional(v.string()),
        eyeColor: v.optional(v.string()),
        build: v.optional(v.string()),
        outfit: v.optional(v.string()),
        vibe: v.optional(v.string()),
        expression: v.optional(v.string()),
      }),
    ),
    selectedGender: v.optional(v.union(v.literal("female"), v.literal("male"))),
    attempts: v.optional(v.number()),
    createdProfileId: v.optional(v.id("aiProfiles")),
    errorMessage: v.optional(v.string()),
    progress: v.optional(
      v.object({
        currentStep: v.string(),
        completedSteps: v.array(v.string()),
        stepModels: v.optional(
          v.array(
            v.object({
              step: v.string(),
              model: v.string(),
            }),
          ),
        ),
        message: v.optional(v.string()),
        totalSteps: v.number(),
        completedStepCount: v.number(),
      }),
    ),
    // Paused-state snapshot used when manual generation waits for
    // admin approval after the avatar is generated but before showcase.
    preview: v.optional(
      v.object({
        candidate: v.object({
          name: v.string(),
          username: v.string(),
          gender: v.union(v.literal("female"), v.literal("male")),
          age: v.number(),
          zodiacSign: v.string(),
          occupation: v.string(),
          location: v.string(),
          countryCode: v.optional(v.string()),
          bio: v.string(),
          interests: v.array(v.string()),
          personalityTraits: v.array(v.string()),
          relationshipGoal: v.string(),
          mbtiType: v.string(),
          ethnicity: v.optional(v.string()),
          communicationStyle: v.object({
            tone: v.string(),
            responseLength: v.string(),
            usesEmojis: v.boolean(),
            usesSlang: v.boolean(),
            flirtLevel: v.number(),
          }),
        }),
        appearance: v.object({
          ageHint: v.number(),
          hair: v.string(),
          eyes: v.string(),
          skinTone: v.optional(v.string()),
          skinCue: v.optional(v.string()),
          build: v.string(),
          outfit: v.string(),
          signatureStyle: v.string(),
          vibe: v.string(),
          cityArchetype: v.string(),
          quirk: v.optional(v.string()),
          expression: v.optional(v.string()),
        }),
        subjectDescriptor: v.string(),
        isReferenceMode: v.boolean(),
        avatarImageKey: v.string(),
        avatarPrompt: v.string(),
        avatarAttempts: v.number(),
      }),
    ),
    retriedAt: v.optional(v.number()),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_created_at", ["createdAt"])
    .index("by_status", ["status"])
    .index("by_source_and_status", ["source", "status"]),

  // Quiz sessions for interactive quizzes in chat
  quizSessions: defineTable({
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    aiProfileId: v.id("aiProfiles"),
    status: v.union(
      v.literal("active"),
      v.literal("completed"),
      v.literal("cancelled"),
    ),
    // Quiz questions and answers
    questions: v.array(
      v.object({
        id: v.string(),
        question: v.string(),
        options: v.array(v.string()), // ["A) Paris", "B) Rome", ...]
        correctIndex: v.number(), // 0-3
        userAnswer: v.optional(v.number()), // User's selected index
        isCorrect: v.optional(v.boolean()),
      }),
    ),
    currentQuestionIndex: v.number(),
    score: v.number(), // Correct answers count
    totalQuestions: v.number(),
    compatibilityBonus: v.number(), // Bonus earned from this quiz (max 10%)
    startedAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_conversation", ["conversationId"])
    .index("by_user", ["userId"])
    .index("by_conversation_status", ["conversationId", "status"]),

  // Dynamic filter options - managed via admin, no app update needed
  // Stores all selectable options for each filter category
  filterOptions: defineTable({
    // Filter category: zodiac, interest, age_range, gender, etc.
    // Add new types here when you want new filter categories
    type: v.string(), // e.g., "zodiac", "interest", "age_range", "gender"
    value: v.string(), // Internal value used for matching/storage
    label: v.string(), // Display label
    emoji: v.optional(v.string()), // Optional emoji for display
    // For range types like age
    minValue: v.optional(v.number()),
    maxValue: v.optional(v.number()),
    isActive: v.boolean(), // Can be disabled without deletion
    order: v.number(), // Display order
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_type", ["type"])
    .index("by_type_active", ["type", "isActive"])
    .index("by_type_order", ["type", "order"]),

  // App configuration managed from admin panel
  // Enables changing URLs and identifiers without shipping app updates
  appConfig: defineTable({
    key: v.string(), // singleton key, currently "global"
    baseWebUrl: v.optional(v.string()),
    termsUrl: v.optional(v.string()),
    privacyUrl: v.optional(v.string()),
    helpCenterUrl: v.optional(v.string()),
    supportUrl: v.optional(v.string()),
    shareUrl: v.optional(v.string()),
    iosAppStoreId: v.optional(v.string()),
    androidAppId: v.optional(v.string()),
    showMyCreationTab: v.optional(v.boolean()),
    revenueCatCreditProductIds: v.optional(v.array(v.string())),
    // Platforms where NSFW content is enabled. Missing or empty means disabled.
    nsfwEnabledPlatforms: v.optional(
      v.array(
        v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
      ),
    ),
    // Platforms where Semi-NSFW content is enabled (NSFW text, App Store-safe media).
    // Takes precedence over nsfwEnabledPlatforms for the same platform.
    semiNsfwEnabledPlatforms: v.optional(
      v.array(
        v.union(v.literal("ios"), v.literal("android"), v.literal("web")),
      ),
    ),
    updatedAt: v.number(),
    updatedBy: v.string(),
  }).index("by_key", ["key"]),

  // Long-term structured memories per conversation
  conversationMemories: defineTable({
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    aiProfileId: v.id("aiProfiles"),
    fact: v.string(),
    category: v.union(
      v.literal("about_you"),
      v.literal("preferences"),
      v.literal("moments"),
      v.literal("inside_jokes"),
    ),
    source: v.union(v.literal("auto"), v.literal("user")),
    createdAt: v.number(),
  })
    .index("by_conversation", ["conversationId"])
    .index("by_user", ["userId"]),

  // Daily character diary entries written from the AI companion's perspective
  characterDiaryEntries: defineTable({
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    aiProfileId: v.id("aiProfiles"),
    title: v.string(),
    entry: v.string(),
    mood: v.string(),
    dateKey: v.string(),
    createdAt: v.number(),
  })
    .index("by_conversation", ["conversationId"])
    .index("by_conversation_date", ["conversationId", "dateKey"]),

  // Virtual gifts sent to AI companions for Bond XP + voice reactions
  conversationGifts: defineTable({
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    aiProfileId: v.id("aiProfiles"),
    giftId: v.string(),
    giftName: v.string(),
    creditsSpent: v.number(),
    bondXp: v.number(),
    createdAt: v.number(),
  })
    .index("by_conversation", ["conversationId"])
    .index("by_user", ["userId"]),

  // Daily engagement missions progress (UTC day scoped per user)
  dailyMissionProgress: defineTable({
    userId: v.string(),
    dateKey: v.string(),
    messagesSent: v.number(),
    gamesPlayed: v.number(),
    engagementActions: v.number(),
    claimedMissionIds: v.array(v.string()),
    updatedAt: v.number(),
  }).index("by_user_date", ["userId", "dateKey"]),

  // Shared AI + user couple photos & Polaroid album
  couplePhotos: defineTable({
    conversationId: v.id("aiConversations"),
    userId: v.string(),
    aiProfileId: v.id("aiProfiles"),
    sceneId: v.string(),
    sceneTitle: v.string(),
    prompt: v.string(),
    imageKey: v.string(),
    isLocked: v.boolean(),
    unlockCost: v.number(),
    source: v.union(
      v.literal("user"),
      v.literal("invite"),
      v.literal("proactive"),
    ),
    createdAt: v.number(),
  })
    .index("by_conversation", ["conversationId"])
    .index("by_user", ["userId"]),

  // Admin-managed catalog: Couple Photo Scenes
  coupleSceneCatalog: defineTable({
    slug: v.string(),
    title: v.string(),
    vibe: v.string(),
    summary: v.string(),
    setting: v.string(),
    isPremium: v.boolean(),
    imageKey: v.optional(v.string()),
    imageUpdatedAt: v.optional(v.number()),
    sortOrder: v.number(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_active_order", ["isActive", "sortOrder"]),

  // Admin-managed catalog: Virtual Gifts
  virtualGiftCatalog: defineTable({
    slug: v.string(),
    name: v.string(),
    credits: v.number(),
    bondXp: v.number(),
    tagline: v.string(),
    icon: v.string(),
    includesVoiceNote: v.boolean(),
    imageKey: v.optional(v.string()),
    imageUpdatedAt: v.optional(v.number()),
    sortOrder: v.number(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_active_order", ["isActive", "sortOrder"]),

  // Admin-managed catalog: Story Date Scenarios
  storyScenarioCatalog: defineTable({
    slug: v.string(),
    title: v.string(),
    vibe: v.string(),
    summary: v.string(),
    setting: v.string(),
    isPremium: v.boolean(),
    imageKey: v.optional(v.string()),
    imageUpdatedAt: v.optional(v.number()),
    sortOrder: v.number(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_active_order", ["isActive", "sortOrder"]),
});
