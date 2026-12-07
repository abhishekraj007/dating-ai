export interface CoupleScene {
  id: string;
  title: string;
  vibe: string;
  summary: string;
  setting: string;
  isPremium: boolean;
}

export const COUPLE_SCENES: ReadonlyArray<CoupleScene> = [
  {
    id: "rainy-cafe-polaroid",
    title: "Rainy Café Polaroid",
    vibe: "Cozy",
    summary: "Sharing warm drinks in a corner booth while rain streaks the window",
    setting:
      "Warm dimly lit corner cafe booth, rain-streaked glass window, two ceramic mugs on a wooden table, soft amber glow, candid Polaroid selfie angle.",
    isPremium: false,
  },
  {
    id: "golden-hour-beach",
    title: "Golden Hour Beach",
    vibe: "Warm",
    summary: "Candid sunset selfie on a breezy coastal boardwalk",
    setting:
      "Sandy beach boardwalk just before sunset, warm golden sunlight, soft ocean waves and pastel sky behind both people, relaxed beach attire.",
    isPremium: false,
  },
  {
    id: "arcade-photo-booth",
    title: "Arcade Photo Booth",
    vibe: "Playful",
    summary: "Close-up neon photo booth frame, laughing together",
    setting:
      "Inside a cozy retro photo booth with colorful neon arcade bokeh in the background, playful smiling close-up candid framing.",
    isPremium: false,
  },
  {
    id: "cozy-movie-night",
    title: "Cozy Movie Night",
    vibe: "Cozy",
    summary: "Relaxed sofa selfie with warm fairy lights and popcorn",
    setting:
      "Cozy modern apartment living room at night, plush sofa, warm string fairy lights and soft television glow in the background, bowl of popcorn.",
    isPremium: false,
  },
  {
    id: "road-trip-selfie",
    title: "Sunset Road Trip",
    vibe: "Adventure",
    summary: "Scenic overlook selfie leaning against a car at dusk",
    setting:
      "Scenic mountain highway overlook at dusk, pastel sunset horizon, leaning comfortably together near a car with wind-tousled hair.",
    isPremium: false,
  },
  {
    id: "paris-midnight",
    title: "Paris Midnight Walk",
    vibe: "Romantic",
    summary: "Twilight stroll past Parisian cafés with the Eiffel glow",
    setting:
      "Charming Parisian cobblestone street at blue hour twilight, warm bistro cafe lights and softly glowing Eiffel Tower silhouette in the distance.",
    isPremium: true,
  },
  {
    id: "rooftop-dinner",
    title: "Rooftop City Lights",
    vibe: "Evening",
    summary: "Candlelit rooftop terrace portrait over the night skyline",
    setting:
      "Upscale candlelit rooftop terrace at night, sparkling city skyline bokeh behind both people, smart-casual evening outfits, warm ambient lighting.",
    isPremium: true,
  },
  {
    id: "private-yacht",
    title: "Sunset Yacht Deck",
    vibe: "Luxury",
    summary: "Breezy golden-hour portrait over calm turquoise water",
    setting:
      "Teak deck of a yacht at golden hour with calm turquoise ocean and distant coastline glow behind them, sunlit candid portrait.",
    isPremium: true,
  },
];

export function getCoupleSceneById(sceneId: string): CoupleScene | undefined {
  return COUPLE_SCENES.find((scene) => scene.id === sceneId);
}

export function buildCouplePhotoPrompt(args: {
  companionName: string;
  sceneTitle: string;
  sceneSetting: string;
  customNote?: string;
}): string {
  const customLine = args.customNote?.trim()
    ? ` Specific moment request: ${args.customNote.trim().slice(0, 180)}.`
    : "";

  return [
    "Create a realistic, candid smartphone-style couple photograph featuring BOTH people from the two input reference images together in the same frame.",
    `Subject 1 (from reference image 1, ${args.companionName}): preserve their exact face, eyes, smile, skin tone, hair texture, and likeness faithfully.`,
    "Subject 2 (from reference image 2, the user): preserve their exact face, facial structure, skin tone, hair, and likeness faithfully.",
    "Framing: chest-up candid couple photo sitting or standing closely side by side, natural warm expressions, authentic skin textures, realistic depth of field.",
    `Scene (${args.sceneTitle}): ${args.sceneSetting}${customLine}`,
    "Strict content safety: tasteful, wholesome, PG-13 romantic/friendly couple photo with everyday modest clothing. Do NOT blend faces or alter either person's identity.",
  ].join(" ");
}
