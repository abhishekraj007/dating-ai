import { AVATAR_SHOT_STYLES } from "../profileGenerationData";
import type {
  AppearanceProfile,
  ProfileCandidate,
  SceneVignette,
  ShowcaseGaze,
  ShowcaseSlotPlan,
} from "./types";
import { genderNoun } from "./appearance";
import { randomItem } from "./textUtils";

export type ImagePromptInput = {
  subjectDescriptor: string;
  action: string;
  setting: string;
  composition: string;
  lighting: string;
  style: string;
  expression?: string;
  vibe?: string;
  cityArchetype?: string;
};

export function buildImagePromptCore(input: ImagePromptInput): string {
  // Kept intentionally short. The previous, longer cue ("Beautiful clear skin,
  // attractive well-proportioned features, photogenic and appealing, high-
  // quality dating profile photo") was redundant with the photorealistic
  // preamble and paradoxically primed the model to over-smooth skin or
  // amplify cues like freckles.
  const realismCues = "";

  const settingWithContext = [
    input.setting,
    input.cityArchetype ? `in a ${input.cityArchetype}` : null,
    input.vibe ? `${input.vibe} aesthetic` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const parts: string[] = [
    `Photorealistic portrait of ${input.subjectDescriptor}`,
    input.expression ? `with ${input.expression}` : null,
    input.action,
    settingWithContext,
    input.composition,
    input.lighting,
    input.style,
    realismCues,
  ].filter(
    (part): part is string => typeof part === "string" && part.length > 0,
  );

  let prompt = parts.join(". ");
  if (!prompt.endsWith(".")) prompt += ".";

  return prompt;
}

export function buildAvatarPrompt(
  candidate: ProfileCandidate,
  appearance: AppearanceProfile,
  subjectDescriptor: string,
): string {
  const shot = randomItem(AVATAR_SHOT_STYLES);
  return buildImagePromptCore({
    subjectDescriptor,
    action: `relaxed and real`,
    setting: shot.setting,
    composition: shot.composition,
    lighting: shot.lighting,
    style: shot.style,
    vibe: appearance.vibe,
    cityArchetype: appearance.cityArchetype,
  });
}

const GAZE_DIRECTIONS: Record<ShowcaseGaze, string> = {
  camera:
    "Face the camera squarely, head upright and chin level. Both eyes look directly into the lens with relaxed eye contact.",
  left: "Turn the head and eyes together toward a friend just to the viewer's left of the camera. The nose and gaze point the same way.",
  down: "Dip the chin slightly and let the eyes follow naturally downward, as in a quiet pause.",
  right:
    "Turn the head and eyes together toward a friend just to the viewer's right of the camera. The nose and gaze point the same way.",
};

// The image provider already prepends the avatar identity instructions.
// Reusing the avatar's text descriptor can also bring back its outfit and styling.
export function buildShowcasePromptFromPlan(
  plan: ShowcaseSlotPlan,
  candidate: ProfileCandidate,
  vignette: SceneVignette | null = null,
): string {
  const custom = plan.sceneId === "custom";
  const outfit = vignette?.outfit ?? plan.outfitSuggestion;
  return [
    `One candid, unfiltered phone photo of the ${candidate.age}-year-old ${genderNoun(candidate.gender)}.`,
    plan.gaze
      ? GAZE_DIRECTIONS[plan.gaze]
      : "Let the head turn naturally with the gaze.",
    plan.outfitSuggestion &&
      "Keep the same person but replace the reference clothing, not just its color.",
    /[.!?]$/.test(plan.moment) ? plan.moment : `${plan.moment}.`,
    plan.framing,
    custom && !vignette
      ? "Follow the requested clothing if specified; otherwise choose a different garment and neckline from the reference."
      : outfit
        ? `Wearing ${outfit}.`
        : "A fresh, understated outfit suited to the occasion.",
    vignette && `In the background: ${vignette.settingDetail}.`,
    "Focus on the eyes. Keep natural skin texture, individual stray hairs, true-to-life color and soft shadows consistent with the available light.",
    custom
      ? "Natural posture and proportions."
      : "Relaxed posture, hands resting naturally or outside the crop.",
    "Keep the background secondary, without legible text or logos.",
  ]
    .filter(Boolean)
    .join(" ");
}
