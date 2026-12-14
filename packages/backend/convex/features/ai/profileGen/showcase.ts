import {
  type ShowcaseScene,
  SHOWCASE_MAX_COUNT,
  SHOWCASE_MIN_COUNT,
  SHOWCASE_SCENES,
} from "../profileGenerationData";
import type {
  AppearanceProfile,
  ProfileCandidate,
  SceneVignette,
  ShowcaseGaze,
  ShowcaseSlotPlan,
  ShowcaseSlotPrompt,
} from "./types";
import { buildShowcasePromptFromPlan } from "./prompts";
import { shuffle } from "./textUtils";
import { generateShowcaseVignettes } from "./vignettes";

type GenerateShowcasePromptOptions = {
  promptSuggestion?: string;
  gallery?: { imageUrls: string[]; gallerySize: number };
  excludeIds?: Set<string>;
  onVignetteError?: (error: unknown) => void;
};

// Distinct upper-body silhouettes stay visible even in a tight portrait.
// This also gives consecutive admin clicks different outfits without a planner.
const ADMIN_OUTFITS = [
  "a sky-blue linen button-down with rolled sleeves",
  "a burgundy ribbed mock-neck sweater",
  "a light denim jacket over a white crew-neck tee",
  "a cream short-sleeve knit polo with a folded collar",
  "a forest-green zip hoodie over a cotton tee",
  "a rust long-sleeve waffle-knit henley",
  "a navy blazer with narrow lapels over an ivory shirt",
  "a soft grey V-neck cardigan with large buttons",
  "a white and blue striped boat-neck pullover",
  "a sand-colored canvas chore jacket with patch pockets",
];

/**
 * Soft per-category cap: a single profile's grid should never feel clustered.
 * We allow at most this many scenes from the same category before we start
 * skipping further candidates in that category (unless the pool is exhausted).
 */
const CATEGORY_SOFT_CAP = 1;

/**
 * Minimum share of the grid that must be `flirty` or `bold` scenes. This is
 * the "swipe hook" guarantee: every grid contains at least this fraction of
 * scenes that tend to stop a thumb. For a 5-slot grid this resolves to 2.
 * Dating-app context: all-cozy grids under-perform, so we deliberately tilt.
 */
const BOLD_FLIRTY_MIN_RATIO = 0.4;

// Keep crop and expression independent of the direction chosen for the shot.
const SHOWCASE_FRAMINGS = [
  "Chest-up at eye level with a small, easy smile.",
  "Waist-up, just starting to laugh.",
  "Head and shoulders just off center, a thoughtful expression.",
  "From mid-thigh up, shoulders angled and a confident smile.",
  "Chest-up, listening with a hint of amusement.",
  "Waist-up with space to one side, relaxed just after a laugh.",
];

const CANDID_GAZES = ["left", "down", "right"] as const;

function gazeForSlot(index: number): ShowcaseGaze {
  if (index % 2 === 0) return "camera";
  return CANDID_GAZES[Math.floor(index / 2) % CANDID_GAZES.length];
}

function nextGalleryGaze(size: number, recent: ShowcaseGaze[]): ShowcaseGaze {
  if (!recent.length) return gazeForSlot(size);
  // Prefer what was actually rendered over what the previous prompt requested.
  if (recent[recent.length - 1] !== "camera") return "camera";
  const next = gazeForSlot(size);
  if (next !== "camera" && !recent.includes(next)) return next;
  return CANDID_GAZES.find((gaze) => !recent.includes(gaze)) ?? "camera";
}

function isBoldOrFlirty(scene: ShowcaseScene): boolean {
  return scene.boldness === "bold" || scene.boldness === "flirty";
}

function scoreSceneMatch(
  scene: ShowcaseScene,
  candidateInterestSet: Set<string>,
  vibeLower: string,
): boolean {
  const interestMatch =
    scene.interestAffinity?.some((i) =>
      candidateInterestSet.has(i.toLowerCase()),
    ) ?? false;
  const vibeMatch =
    scene.vibeAffinity?.some((v) => v.toLowerCase() === vibeLower) ?? false;
  return interestMatch || vibeMatch;
}

/**
 * Selects `count` scenes for a profile:
 *   1. affinity-matched scenes come first (shuffled),
 *   2. remaining scenes fill the rest (shuffled),
 *   3. we enforce a soft per-category cap so we never pick 3 indoor_cozy shots
 *      before running out of other categories.
 *
 * Retries (excludeIds non-empty) fall through the category cap if necessary,
 * since by that point we're just filling a missing slot.
 */
export function pickShowcaseScenes(
  candidate: ProfileCandidate,
  appearance: AppearanceProfile,
  count: number,
  excludeIds: Set<string> = new Set(),
): ShowcaseScene[] {
  const candidateInterestSet = new Set(
    candidate.interests.map((i) => i.toLowerCase()),
  );
  const vibeLower = appearance.vibe.toLowerCase();

  const pool = SHOWCASE_SCENES.filter((scene) => !excludeIds.has(scene.id));

  const preferred: ShowcaseScene[] = [];
  const rest: ShowcaseScene[] = [];
  for (const scene of pool) {
    if (scoreSceneMatch(scene, candidateInterestSet, vibeLower)) {
      preferred.push(scene);
    } else {
      rest.push(scene);
    }
  }

  const filterPet = (scenes: ShowcaseScene[]): ShowcaseScene[] =>
    scenes.filter((scene) => scene.id !== "with_pet" || Math.random() < 0.25);

  const ordered = [
    ...shuffle(filterPet(preferred)),
    ...shuffle(filterPet(rest)),
  ];

  // Single admin additions have no previous scene IDs. Mix in other settings
  // so a single matching hobby doesn't force every addition into the same place.
  if (count === 1 && excludeIds.size === 0 && Math.random() < 0.5) {
    return shuffle(ordered).slice(0, 1);
  }

  // First pass: respect the per-category soft cap.
  const categoryCounts = new Map<string, number>();
  const selected: ShowcaseScene[] = [];
  const deferred: ShowcaseScene[] = [];

  for (const scene of ordered) {
    const current = categoryCounts.get(scene.category) ?? 0;
    if (current < CATEGORY_SOFT_CAP) {
      selected.push(scene);
      categoryCounts.set(scene.category, current + 1);
      if (selected.length >= count) break;
    } else {
      deferred.push(scene);
    }
  }

  // Second pass: if we still need more slots, fall through the cap.
  if (selected.length < count) {
    for (const scene of deferred) {
      selected.push(scene);
      if (selected.length >= count) break;
    }
  }

  const finalSelection = selected.slice(0, count);

  // Third pass: swipe-hook guarantee. Enforce a minimum share of flirty/bold
  // scenes. If the category-coverage pass under-shot the target, swap the
  // lowest-priority `casual` entries (from the tail of the grid, which is
  // where the user sees "extra" shots) with the best available flirty/bold
  // scenes from the rest of the pool. Retries (excludeIds non-empty) are
  // exempted — the retry path just needs *a* valid scene.
  if (count > 1 && excludeIds.size === 0) {
    return enforceBoldFlirtyFloor(finalSelection, pool, count);
  }
  return finalSelection;
}

/**
 * If `selected` has fewer than `ceil(count * BOLD_FLIRTY_MIN_RATIO)` flirty-
 * or-bold scenes, replace trailing casual scenes with flirty/bold picks from
 * the remaining pool. Falls back gracefully when the pool has insufficient
 * flirty/bold options (e.g. after heavy interest filtering).
 */
function enforceBoldFlirtyFloor(
  selected: ShowcaseScene[],
  pool: ShowcaseScene[],
  count: number,
): ShowcaseScene[] {
  const minBoldFlirty = Math.max(1, Math.ceil(count * BOLD_FLIRTY_MIN_RATIO));
  const currentBoldFlirty = selected.filter(isBoldOrFlirty).length;
  if (currentBoldFlirty >= minBoldFlirty) return selected;

  const selectedIds = new Set(selected.map((s) => s.id));
  const available = shuffle(
    pool.filter((s) => !selectedIds.has(s.id) && isBoldOrFlirty(s)),
  );
  if (available.length === 0) return selected;

  const replacements = [...selected];
  let needed = minBoldFlirty - currentBoldFlirty;

  // Replace from the tail (later grid positions) backwards, only swapping
  // `casual` entries so we preserve any diverse category coverage we have.
  for (
    let i = replacements.length - 1;
    i >= 0 && needed > 0 && available.length > 0;
    i -= 1
  ) {
    const current = replacements[i];
    if (current?.boldness === "casual") {
      const nextIndex = available.findIndex(
        (scene) =>
          scene.category === current.category ||
          !replacements.some((item) => item.category === scene.category),
      );
      if (nextIndex === -1) continue;
      const [next] = available.splice(nextIndex, 1);
      replacements[i] = next;
      needed -= 1;
    }
  }

  return replacements;
}

export function randomShowcaseCount(): number {
  return (
    SHOWCASE_MIN_COUNT +
    Math.floor(Math.random() * (SHOWCASE_MAX_COUNT - SHOWCASE_MIN_COUNT + 1))
  );
}

export function planShowcaseSlots(
  candidate: ProfileCandidate,
  appearance: AppearanceProfile,
  count: number,
  excludeIds: Set<string> = new Set(),
): ShowcaseSlotPlan[] {
  const scenes = pickShowcaseScenes(candidate, appearance, count, excludeIds);
  const framings = shuffle(SHOWCASE_FRAMINGS);
  return scenes.map((scene, index) => ({
    sceneId: scene.id,
    moment: scene.moment,
    gaze: gazeForSlot(index),
    framing:
      scene.id === "doorstep_selfie"
        ? "Close selfie from just above eye level, a playful smile."
        : framings[index % framings.length],
  }));
}

/**
 * Turns plans + optional vignettes into final prompt strings. Vignettes are
 * applied element-wise; if a vignette is null/undefined the corresponding plan
 * falls back to its sampled baseline.
 */
export function materializeSlotPrompts(
  plans: ShowcaseSlotPlan[],
  candidate: ProfileCandidate,
  vignettes: Array<SceneVignette | null | undefined> = [],
): ShowcaseSlotPrompt[] {
  return plans.map((plan, index) => ({
    sceneId: plan.sceneId,
    prompt: buildShowcasePromptFromPlan(plan, candidate, vignettes[index]),
  }));
}

export async function generateShowcasePrompts(
  candidate: ProfileCandidate,
  appearance: AppearanceProfile,
  count: number,
  options: GenerateShowcasePromptOptions = {},
): Promise<ShowcaseSlotPrompt[]> {
  // An admin's single-photo brief replaces the random scene, including on fallback.
  const suggestion = options.promptSuggestion?.trim();
  const plans: ShowcaseSlotPlan[] =
    suggestion && count === 1
      ? [{ sceneId: "custom", moment: suggestion, framing: "" }]
      : planShowcaseSlots(candidate, appearance, count, options.excludeIds);

  if (options.gallery && plans.length === 1) {
    const offset = candidate.username.charCodeAt(0);
    plans[0].outfitSuggestion =
      ADMIN_OUTFITS[
        (offset + options.gallery.gallerySize) % ADMIN_OUTFITS.length
      ];
  }

  let vignettes: Array<SceneVignette | null> = [];
  try {
    vignettes = await generateShowcaseVignettes(
      candidate,
      appearance,
      plans,
      options.gallery?.imageUrls,
    );
  } catch (error) {
    options.onVignetteError?.(error);
    vignettes = plans.map(() => null);
  }

  if (options.gallery && plans.length === 1 && !suggestion) {
    plans[0].gaze = nextGalleryGaze(
      options.gallery.gallerySize,
      vignettes[0]?.recentGazes ?? [],
    );
  }
  return materializeSlotPrompts(plans, candidate, vignettes);
}

/**
 * Legacy-compatible one-shot helper: plans + materializes without any LLM
 * vignette step. Retained for callers (e.g. retry paths) that can't afford
 * the vignette LLM roundtrip.
 */
export function buildShowcasePrompts(
  candidate: ProfileCandidate,
  appearance: AppearanceProfile,
  count: number,
  excludeIds: Set<string> = new Set(),
): ShowcaseSlotPrompt[] {
  const plans = planShowcaseSlots(candidate, appearance, count, excludeIds);
  return materializeSlotPrompts(plans, candidate);
}
