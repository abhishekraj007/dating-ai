export type StoryScenario = {
  id: string;
  title: string;
  vibe: string;
  summary: string;
  setting: string;
  isPremium: boolean;
};

export const STORY_SCENARIOS: ReadonlyArray<StoryScenario> = [
  {
    id: "midnight-coffee-rain",
    title: "Midnight Coffee in the Rain",
    vibe: "Cozy Romance",
    summary: "Sharing a corner booth while a sudden thunderstorm pours outside.",
    setting:
      "Late-night corner cafe during a warm thunderstorm. Rain streaks the glass window, two mugs sit on a small wooden table, warm amber lighting, quiet jazz playing softly.",
    isPremium: false,
  },
  {
    id: "rooftop-sunset-picnic",
    title: "Rooftop Sunset Picnic",
    vibe: "Golden Hour",
    summary: "Fairy lights, city skyline views, and a blanket under twilight skies.",
    setting:
      "Private city rooftop at golden hour turning to twilight. String lights overhead, a picnic blanket with snacks and sparkling drinks, soft evening breeze, skyline glowing.",
    isPremium: false,
  },
  {
    id: "cozy-movie-marathon",
    title: "Cozy Movie Marathon",
    vibe: "Slow Burn",
    summary: "Rainy Sunday on the couch under one blanket with popcorn.",
    setting:
      "Dimly lit living room on a rainy evening. Soft couch, shared throw blanket, popcorn bowl on the coffee table, movie glow flickering across the room.",
    isPremium: false,
  },
  {
    id: "late-night-road-trip",
    title: "Late-Night Road Trip",
    vibe: "Adventure",
    summary: "Windows down on a coastal highway with a shared playlist.",
    setting:
      "Parked at a scenic coastal overlook at night after driving with the windows down. Ocean waves below, dashboard glow, shared playlist playing softly.",
    isPremium: false,
  },
  {
    id: "stuck-in-elevator",
    title: "Stuck in an Elevator",
    vibe: "Tension",
    summary: "The lights flicker, the elevator stops, and it is just the two of you.",
    setting:
      "High-rise building elevator paused between floors after hours. Soft emergency light, close quarters, playful tension as you wait for maintenance together.",
    isPremium: true,
  },
  {
    id: "fake-dating-gala",
    title: "Fake Dating at a Gala",
    vibe: "Glamour Drama",
    summary: "Dressed to the nines, pretending to be a couple in front of everyone.",
    setting:
      "Upscale candlelit rooftop gala. Formal evening wear, champagne glasses, slipping out onto a quiet marble balcony away from the crowd while keeping up the act.",
    isPremium: true,
  },
  {
    id: "secret-admirer-note",
    title: "Secret Admirer Note",
    vibe: "Mystery",
    summary: "A handwritten note leads you to a hidden bookshop meeting.",
    setting:
      "Quiet, lantern-lit indie bookshop just before closing. Rain tapping the skylight, wooden shelves, a folded handwritten note between the pages.",
    isPremium: true,
  },
  {
    id: "rivals-to-lovers",
    title: "Rivals to Lovers",
    vibe: "Witty Banter",
    summary: "Snowed in at the same boutique cabin after competing all week.",
    setting:
      "Warm mountain cabin during a snowstorm. Crackling fireplace, cedar walls, mugs of hot cocoa, sharp banter softening into genuine chemistry.",
    isPremium: true,
  },
];

export function getStoryScenarioById(
  scenarioId: string,
): StoryScenario | undefined {
  return STORY_SCENARIOS.find((scenario) => scenario.id === scenarioId);
}

export function buildActiveScenarioPromptBlock(
  scenario: { title: string; setting: string } | null | undefined,
): string {
  if (!scenario) {
    return "";
  }

  return `\n\n## Active story date: ${scenario.title}\nCurrent scene: ${scenario.setting}\nStay anchored in this setting and keep the scene immersive, romantic, and App Store-safe (zero explicit nudity or sexual acts). React naturally to what the user says and advance the moment together.`;
}
