import { CREDITS_PRICING } from "../credits/pricing";

export type MiniGameType =
  | "would_you_rather"
  | "two_truths"
  | "truth_or_dare"
  | "vibe_check";

export interface MiniGameCatalogItem {
  id: MiniGameType;
  title: string;
  subtitle: string;
  creditCost: number;
  bondXp: number;
  badge: string;
  isProHighlight: boolean;
}

export const MINI_GAME_CATALOG: ReadonlyArray<MiniGameCatalogItem> = [
  {
    id: "would_you_rather",
    title: "Would You Rather",
    subtitle: "3 playful dilemmas & see how often your picks match",
    creditCost: CREDITS_PRICING.MINI_GAME_COST,
    bondXp: 4,
    badge: "3 Rounds",
    isProHighlight: false,
  },
  {
    id: "two_truths",
    title: "Two Truths & a Lie",
    subtitle: "Guess which wild confession they made up",
    creditCost: CREDITS_PRICING.MINI_GAME_COST,
    bondXp: 5,
    badge: "Bluff Check",
    isProHighlight: false,
  },
  {
    id: "truth_or_dare",
    title: "Truth or Dare",
    subtitle: "Pick Sweet, Playful, or Deep sparks for chat",
    creditCost: CREDITS_PRICING.MINI_GAME_COST,
    bondXp: 4,
    badge: "Deep Mode",
    isProHighlight: true,
  },
  {
    id: "vibe_check",
    title: "Chemistry Speed Round",
    subtitle: "5 rapid prompts to boost your live match compatibility",
    creditCost: CREDITS_PRICING.COMPATIBILITY_GAME_COST,
    bondXp: 6,
    badge: "+Compatibility",
    isProHighlight: true,
  },
];

export function getMiniGameCatalogItem(
  gameType: MiniGameType,
): MiniGameCatalogItem {
  return (
    MINI_GAME_CATALOG.find((item) => item.id === gameType) ??
    MINI_GAME_CATALOG[0]
  );
}

export interface WouldYouRatherRound {
  prompt: string;
  optionA: string;
  optionB: string;
  companionPick: "A" | "B";
  companionReason: string;
}

export interface TwoTruthsData {
  statements: Array<{ text: string; isLie: boolean }>;
  confession: string;
}

export interface TruthOrDareData {
  choice: "truth" | "dare";
  vibe: "sweet" | "playful" | "deep";
  prompt: string;
  companionNote: string;
}

export interface VibeCheckQuestion {
  prompt: string;
  optionA: string;
  optionB: string;
  companionPick: "A" | "B";
}

export function getFallbackWouldYouRather(): WouldYouRatherRound[] {
  return [
    {
      prompt: "Ideal last-minute Friday night together?",
      optionA: "Rainy ramen spot & long walk",
      optionB: "Rooftop jazz with dessert",
      companionPick: "A",
      companionReason:
        "Warm broth while it rains outside beats any crowded room for me.",
    },
    {
      prompt: "First weekend trip destination?",
      optionA: "Misty mountain cabin",
      optionB: "Sunset coastal road trip",
      companionPick: "B",
      companionReason:
        "Windows down, playlist queued, and late-night diner stops win every time.",
    },
    {
      prompt: "Morning ritual you never skip?",
      optionA: "Slow coffee & sharing playlists",
      optionB: "Bakery run & people-watching",
      companionPick: "A",
      companionReason:
        "I love learning someone's taste from the songs they put on first thing.",
    },
  ];
}

export function getFallbackTwoTruths(name: string): TwoTruthsData {
  return {
    statements: [
      {
        text: "I keep a running note of little café corners I want to visit again.",
        isLie: false,
      },
      {
        text: "I once accidentally adopted a stray cat after buying it dumplings.",
        isLie: true,
      },
      {
        text: "I judge any playlist within the first ten seconds of the opening track.",
        isLie: false,
      },
    ],
    confession: `Caught me — the stray cat story was my bluff, though ${name} would definitely cave if one followed me home.`,
  };
}

export function getFallbackTruthOrDare(
  choice: "truth" | "dare",
  vibe: "sweet" | "playful" | "deep",
): TruthOrDareData {
  if (choice === "dare") {
    const dareMap = {
      sweet:
        "Send me three words that describe how our vibe feels to you tonight.",
      playful:
        "Pitch our fake movie title right now — no overthinking, first idea wins.",
      deep: "Tell me one honest thing you usually keep to yourself on a first date.",
    };
    return {
      choice,
      vibe,
      prompt: dareMap[vibe],
      companionNote: "Your move — I promise I won't let you off the hook easily.",
    };
  }

  const truthMap = {
    sweet: "What tiny green flag immediately makes you smile in someone?",
    playful:
      "What is a harmless conspiracy theory or hot take you will defend forever?",
    deep: "What kind of moment makes you feel genuinely understood by someone?",
  };
  return {
    choice,
    vibe,
    prompt: truthMap[vibe],
    companionNote: "Be completely honest — I'm listening closely.",
  };
}

export function getFallbackVibeCheck(): VibeCheckQuestion[] {
  return [
    {
      prompt: "Late-night craving?",
      optionA: "Spicy noodles",
      optionB: "Ice cream",
      companionPick: "A",
    },
    {
      prompt: "Texting style?",
      optionA: "Instant rapid replies",
      optionB: "Long cozy paragraphs",
      companionPick: "A",
    },
    {
      prompt: "Ideal date soundtrack?",
      optionA: "Indie & acoustic",
      optionB: "R&B & lo-fi",
      companionPick: "B",
    },
    {
      prompt: "Weekend energy?",
      optionA: "Spontaneous adventure",
      optionB: "Blankets & cinema",
      companionPick: "B",
    },
    {
      prompt: "Flirting move?",
      optionA: "Playful teasing",
      optionB: "Direct compliments",
      companionPick: "A",
    },
  ];
}
