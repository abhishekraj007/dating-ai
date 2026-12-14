import type { Ethnicity, Gender } from "../profileGenerationData";

export type GenerationFailureCode =
  | "candidate_uniqueness_exhausted"
  | "profile_model_generation_failed"
  | "image_download_retry_exhausted"
  | "image_generation_retry_exhausted"
  | "profile_creation_failed";

export class GenerationFailureError extends Error {
  constructor(
    public readonly code: GenerationFailureCode,
    message: string,
  ) {
    super(message);
    this.name = "GenerationFailureError";
  }
}

export type ProfileCandidate = {
  name: string;
  username: string;
  gender: Gender;
  age: number;
  zodiacSign: string;
  occupation: string;
  location: string;
  countryCode?: string;
  bio: string;
  interests: string[];
  personalityTraits: string[];
  relationshipGoal: string;
  mbtiType: string;
  // Canonical ethnicity value, constrained to `ETHNICITIES` in
  // `profileGenerationData.ts`. Populated on every generation path (LLM
  // blueprint, template fallback, reference-mode vision analysis) so it can
  // be persisted on `aiProfiles` and used for filter queries.
  ethnicity: Ethnicity;
  communicationStyle: {
    tone: string;
    responseLength: string;
    usesEmojis: boolean;
    usesSlang: boolean;
    flirtLevel: number;
  };
};

export type GenerationPreferences = {
  preferredOccupation?: string;
  preferredInterests?: string[];
  preferredLocation?: string;
  // When set, constrains the generated profile to this ethnicity. Must be
  // a member of `ETHNICITIES`. Admin/manual flow and cron rotation both use
  // this; reference-mode passes through the vision model's enum pick.
  ethnicity?: Ethnicity;
};

export type JobProgressStep =
  | "candidate_generation"
  | "avatar_generation"
  | "showcase_generation"
  | "profile_persist";

export type StepModelEntry = {
  step: JobProgressStep;
  model: string;
};

export type CandidateBuildResult = {
  candidate: ProfileCandidate;
  model: string;
};

export type AppearanceProfile = {
  ageHint: number;
  hair: string;
  eyes: string;
  skinTone?: string;
  skinCue?: string;
  build: string;
  outfit: string;
  signatureStyle: string;
  vibe: string;
  cityArchetype: string;
};

export type AppearanceOverrides = {
  skinTone?: string;
  hairColor?: string;
  hairStyle?: string;
  eyeColor?: string;
  build?: string;
  outfit?: string;
  vibe?: string;
};

export type ShowcaseSlotPrompt = {
  sceneId: string;
  prompt: string;
};

// --- Showcase scene planning ---

export const SHOWCASE_GAZES = ["camera", "left", "down", "right"] as const;
export type ShowcaseGaze = (typeof SHOWCASE_GAZES)[number];

export type ShowcaseSlotPlan = {
  sceneId: string;
  moment: string;
  framing: string;
  gaze?: ShowcaseGaze;
  outfitSuggestion?: string;
};

export type SceneVignette = {
  settingDetail: string;
  outfit: string;
  recentGazes?: ShowcaseGaze[];
};
