export type Gender = "female" | "male";

// --- Ethnicity vocabulary ---
//
// Vocabulary chosen for how real users self-identify, not anthropological
// taxonomy. Asia gets specific nationalities because English-speaking users
// actually distinguish them; Africa/Europe/Latin America get broader buckets
// because users rarely filter below that level. Matches typical dating-app
// conventions (Hinge/Bumble) adjusted toward plain-language labels.
//
// Used in three places:
//   1) `aiProfiles.ethnicity` - stored on every generated profile.
//   2) Candidate blueprint Zod schema - LLM is forced to pick from this list.
//   3) Vision analysis in reference mode - vision LLM constrained to same list.
//
// When adding/removing entries, keep in mind: any value written to
// `aiProfiles.ethnicity` must appear in this list for the filter UI to match.
// Old profiles with obsolete values will simply not match the filter.
export const ETHNICITIES = [
  "Indian",
  "Chinese",
  "Japanese",
  "Korean",
  "Vietnamese",
  "Filipino",
  "Asian",
  "Middle Eastern",
  "Black",
  "Hispanic",
  "White",
  "Mixed",
] as const;

export type Ethnicity = (typeof ETHNICITIES)[number];

// Broad filter groups expand to the specific stored values they should match.
// `aiProfiles.ethnicity` always stores exactly one canonical value from
// `ETHNICITIES`; callers can use these helpers to support wider searches such
// as "Asian" matching "Indian" and "Japanese" without duplicating fields.
export const ETHNICITY_FILTER_EXPANSIONS: Record<
  Ethnicity,
  readonly Ethnicity[]
> = {
  Indian: ["Indian"],
  Chinese: ["Chinese"],
  Japanese: ["Japanese"],
  Korean: ["Korean"],
  Vietnamese: ["Vietnamese"],
  Filipino: ["Filipino"],
  Asian: [
    "Asian",
    "Indian",
    "Chinese",
    "Japanese",
    "Korean",
    "Vietnamese",
    "Filipino",
  ],
  "Middle Eastern": ["Middle Eastern"],
  Black: ["Black"],
  Hispanic: ["Hispanic"],
  White: ["White"],
  Mixed: ["Mixed"],
};

export function expandEthnicityFilters(
  ethnicities: readonly Ethnicity[],
): Ethnicity[] {
  const expanded = new Set<Ethnicity>();
  for (const ethnicity of ethnicities) {
    for (const value of ETHNICITY_FILTER_EXPANSIONS[ethnicity]) {
      expanded.add(value);
    }
  }
  return Array.from(expanded);
}

export function ethnicityMatchesFilters(
  ethnicity: Ethnicity | undefined,
  filters: readonly Ethnicity[],
): boolean {
  if (!ethnicity) return false;
  if (filters.length === 0) return true;
  return expandEthnicityFilters(filters).includes(ethnicity);
}

// --- Tuning knobs ---

export const FEMALE_WEIGHT = 0.75;
export const SEMANTIC_SIMILARITY_THRESHOLD = 0.42;
export const MAX_GENERATION_ATTEMPTS = 12;
export const SHOWCASE_MIN_COUNT = 4;
export const SHOWCASE_MAX_COUNT = 6;
export const SHOWCASE_MIN_SUCCESS = 3;

// --- Name / identity pools ---

export const FIRST_NAMES: Record<Gender, string[]> = {
  female: [
    "Ava",
    "Mila",
    "Ivy",
    "Nora",
    "Lena",
    "Aria",
    "Zara",
    "Sage",
    "Nia",
    "Maya",
    "Elise",
    "Rhea",
    "Priya",
    "Aisha",
    "Sofia",
    "Camille",
    "Emi",
    "Yuki",
    "Leilani",
    "Imani",
  ],
  male: [
    "Kai",
    "Noah",
    "Milo",
    "Axel",
    "Theo",
    "Jasper",
    "Luca",
    "Ryder",
    "Aiden",
    "Dylan",
    "Evan",
    "Rowan",
    "Arjun",
    "Omar",
    "Mateo",
    "Elias",
    "Ren",
    "Kenji",
    "Malik",
    "Diego",
  ],
};

export const LAST_NAMES = [
  "Rivera",
  "Chen",
  "Park",
  "Nguyen",
  "Santos",
  "Kim",
  "Wright",
  "Cruz",
  "Sharma",
  "Patel",
  "Martinez",
  "Singh",
  "Okafor",
  "Tanaka",
  "Rossi",
  "Ahmed",
  "Kowalski",
  "Bennett",
  "Silva",
  "Abebe",
];

export const OCCUPATIONS: Record<Gender, string[]> = {
  female: [
    "Content Creator",
    "Product Designer",
    "Photographer",
    "Barista",
    "Marketing Strategist",
    "Dance Instructor",
    "Startup Founder",
    "ICU Nurse",
    "Pastry Chef",
    "Veterinary Tech",
    "Grad Student in Neuroscience",
    "Indie Game Dev",
    "Ceramicist",
    "Film Editor",
    "Yoga Teacher",
    "UX Researcher",
    "Civil Engineer",
    "Clinical Psychologist",
    "Architecture Student",
    "Music Journalist",
  ],
  male: [
    "Software Engineer",
    "Music Producer",
    "Fitness Coach",
    "Filmmaker",
    "UX Designer",
    "Chef",
    "Entrepreneur",
    "ER Doctor",
    "Structural Engineer",
    "Indie Game Dev",
    "Grad Student in Physics",
    "Carpenter",
    "Pastry Chef",
    "Park Ranger",
    "High School Teacher",
    "Investigative Journalist",
    "Climbing Guide",
    "Industrial Designer",
    "Luthier",
    "Urban Planner",
  ],
};

export const INTERESTS = [
  "Travel",
  "Gym",
  "Coffee",
  "Film Photography",
  "Gaming",
  "Vinyl Records",
  "Fashion",
  "Cooking",
  "Hiking",
  "Art",
  "Podcasts",
  "Movies",
  "Skincare",
  "Books",
  "Tennis",
  "Bouldering",
  "Thrifting",
  "Matcha",
  "Running Clubs",
  "Tarot",
  "Open Mic Nights",
  "Pottery",
  "Surfing",
  "Salsa Dancing",
  "Farmers Markets",
  "Road Trips",
  "Baking Sourdough",
  "Board Games",
  "Scuba Diving",
  "Plant Parenting",
  "Journaling",
  "Yoga",
  "Skateboarding",
  "Language Learning",
  "Cycling",
  "Live Music",
  "Chess",
  "Volunteering",
  "Astrology",
  "Stand-up Comedy",
];

export const PERSONALITY_TRAITS = [
  "Confident",
  "Playful",
  "Adventurous",
  "Ambitious",
  "Witty",
  "Loyal",
  "Calm",
  "Outgoing",
  "Curious",
  "Romantic",
  "Thoughtful",
  "Observant",
  "Sarcastic",
  "Gentle",
  "Driven",
  "Down-to-earth",
];

export const ZODIAC_SIGNS = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
];

export const RELATIONSHIP_GOALS = [
  "something meaningful with fun energy",
  "a slow-burn connection that feels real",
  "a playful relationship with deep conversations",
  "a best-friend and partner vibe",
  "someone to cook weeknight dinners with",
  "a low-stakes first date, see where it goes",
  "a partner who gets my weird humor",
  "long walks and longer conversations",
  "no games, just honest chemistry",
];

export const MBTI_TYPES = [
  "INTJ",
  "INTP",
  "ENTJ",
  "ENTP",
  "INFJ",
  "INFP",
  "ENFJ",
  "ENFP",
  "ISTJ",
  "ISFJ",
  "ESTJ",
  "ESFJ",
  "ISTP",
  "ISFP",
  "ESTP",
  "ESFP",
];

// --- Appearance pools (ephemeral — never persisted) ---

export const HAIR_COLORS = [
  "jet black",
  "dark brown",
  "chestnut brown",
  "warm auburn",
  "honey blonde",
  "platinum blonde",
  "strawberry blonde",
  "deep burgundy",
  "ash brown",
  "copper red",
  "cool black with highlights",
  "natural dark brown with sun-lightened ends",
];

export const HAIR_STYLES_FEMALE = [
  "long wavy hair with a middle part",
  "shoulder-length straight hair",
  "short tousled bob",
  "long straight hair tucked behind the ears",
  "curly shoulder-length hair",
  "loose beach waves past the shoulders",
  "pixie cut with side-swept bangs",
  "long hair in a messy low bun",
  "braided crown with wisps framing the face",
  "blunt bob with curtain bangs",
];

export const HAIR_STYLES_MALE = [
  "short textured crop with a slight fringe",
  "medium-length messy hair",
  "classic side part",
  "tight buzz cut",
  "curly medium-length hair",
  "shoulder-length hair tucked behind the ears",
  "short fade with a bit of volume on top",
  "bed-head tousled style",
];

export const EYE_COLORS = [
  "dark brown",
  "hazel",
  "amber",
  "warm brown with gold flecks",
  "deep green",
  "soft blue-gray",
  "steel blue",
  "black-brown",
];

export const EYE_SHAPES = [
  "almond-shaped",
  "slightly upturned",
  "wide-set",
  "monolid",
  "round",
  "deep-set",
];

export const SKIN_TONES = [
  "fair skin with cool undertones",
  "warm ivory skin",
  "light olive skin",
  "warm olive skin",
  "golden tan skin",
  "warm brown skin",
  "deep brown skin with warm undertones",
  "rich dark skin with cool undertones",
  "medium beige skin",
];

export const SKIN_CUES = [
  "smooth glowing skin with a natural radiance",
  "subtle dimples when smiling",
  "flawless complexion with a soft healthy glow",
  "clear luminous skin, naturally lit",
  "a sunkissed golden glow on the cheeks",
  "dewy fresh skin with a natural highlight",
  "warm even-toned skin with a slight flush on the cheeks",
];

export const BUILDS_FEMALE = [
  "slim toned build, around 5'5\"",
  "petite with a fit frame, around 5'3\"",
  "athletic toned build, around 5'7\"",
  "curvy with a fit waist, around 5'5\"",
  "tall and slender with long legs, around 5'9\"",
  "hourglass figure with a toned midsection, around 5'6\"",
  "voluptuous curvy figure with full hips, around 5'4\"",
  "thick and curvy with a defined waist, around 5'5\"",
  "busty athletic build with toned legs, around 5'6\"",
  "fit petite build with a flat stomach, around 5'2\"",
];

export const BUILDS_MALE = [
  "lean muscular build, around 5'11\"",
  "athletic build with broad shoulders and defined arms, around 6'0\"",
  "tall and fit, around 6'2\"",
  "toned athletic build, around 5'10\"",
  "muscular and strong, around 6'0\"",
  "lean swimmer's build with visible definition, around 6'1\"",
  "broad muscular build with a V-taper, around 6'0\"",
  "tall athletic build with defined abs, around 6'3\"",
  "compact muscular build, around 5'9\"",
  "lean fit surfer build, around 5'11\"",
];

export const STYLE_SIGNATURES_FEMALE = [
  "a small gold hoop in each ear and a dainty layered necklace",
  "a tiny nose stud and a silver ring on the index finger",
  "thin-frame tortoiseshell glasses",
  "a delicate tattoo on the inner forearm",
  "a signature red lip and minimal jewelry",
  "stacked thin gold rings on both hands",
  "a small cross necklace and stud earrings",
  "round wire-frame glasses and a half-up hair clip",
];

export const STYLE_SIGNATURES_MALE = [
  "a small silver stud in one ear",
  "a leather cord bracelet on the right wrist",
  "thin-frame round glasses",
  "a subtle sleeve tattoo visible below short sleeves",
  "a simple silver chain around the neck",
  "a vintage watch with a worn leather strap",
  "a trimmed short beard with a clean groomed look",
  "no jewelry, just a clean minimalist look",
];

export const OUTFIT_STYLES_FEMALE = [
  // Stylish casual
  "a fitted crop top and high-waisted jeans",
  "a flowy summer dress with thin straps",
  "a tight ribbed tank top and a denim skirt",
  "an oversized blazer over a lace bralette",
  "a bodycon mini dress",
  "a silk camisole and tailored trousers",
  "a cropped sweater showing a hint of midriff",
  // Sexy / revealing
  "a low-cut bodysuit and high-waisted shorts",
  "a sheer mesh top over a bralette",
  "a tight mini skirt and an off-shoulder top",
  "a backless halter dress",
  "a deep V-neck dress with a thigh-high slit",
  "a fitted bikini top and a sarong wrap",
  "a lace-trimmed slip dress",
  // Athletic / active
  "a sports bra and yoga leggings",
  "a matching athletic set showing toned midriff",
];

export const OUTFIT_STYLES_MALE = [
  // Stylish casual
  "a fitted henley with rolled sleeves",
  "a crisp white t-shirt and dark jeans",
  "an open button-down shirt over a fitted tee",
  "a well-fitted polo and chinos",
  "a leather jacket over a plain crew neck",
  "a linen shirt with top buttons open",
  // Athletic / active
  "a fitted tank top showing defined arms",
  "athletic shorts and a compression top",
  // Smart casual
  "a tailored blazer with no undershirt, chest visible",
  "a slim turtleneck sweater",
  "a casual suit jacket with a v-neck underneath",
];

export const VIBES = [
  "clean-girl",
  "streetwear",
  "cottagecore",
  "downtown minimalist",
  "preppy",
  "athleisure",
  "goth-lite",
  "indie",
  "dark academia",
  "coastal",
  "Y2K",
  "soft-minimal",
];

export const CITY_ARCHETYPES = [
  "coastal college town",
  "dense creative metro",
  "mountain-side city",
  "beach-suburb",
  "artsy mid-size city",
  "warehouse-district neighborhood of a big city",
  "quiet tree-lined residential neighborhood",
  "design-district downtown",
  "historic cobblestone old-town",
];

// Maps each city archetype to concrete "City, Region" strings for the
// location field displayed on profile cards and fed to the agent prompt.
export const LOCATIONS_BY_ARCHETYPE: Record<string, string[]> = {
  "coastal college town": [
    "Santa Cruz, CA",
    "San Luis Obispo, CA",
    "Wilmington, NC",
    "Santa Barbara, CA",
    "Savannah, GA",
    "Byron Bay, AU",
    "Brighton, UK",
  ],
  "dense creative metro": [
    "Brooklyn, NY",
    "Los Angeles, CA",
    "East London, UK",
    "Berlin, DE",
    "Toronto, CA",
    "Melbourne, AU",
    "Portland, OR",
    "Amsterdam, NL",
  ],
  "mountain-side city": [
    "Boulder, CO",
    "Asheville, NC",
    "Salt Lake City, UT",
    "Innsbruck, AT",
    "Queenstown, NZ",
    "Banff, CA",
  ],
  "beach-suburb": [
    "Encinitas, CA",
    "Bondi, AU",
    "Haleiwa, HI",
    "Venice Beach, CA",
    "Gold Coast, AU",
    "Biarritz, FR",
  ],
  "artsy mid-size city": [
    "Austin, TX",
    "Nashville, TN",
    "Lisbon, PT",
    "Marfa, TX",
    "Providence, RI",
    "Ghent, BE",
    "Oaxaca, MX",
  ],
  "warehouse-district neighborhood of a big city": [
    "Bushwick, NY",
    "Hackney, UK",
    "Kreuzberg, DE",
    "Fitzroy, AU",
    "Logan Square, IL",
    "Barrio Italia, CL",
  ],
  "quiet tree-lined residential neighborhood": [
    "Evanston, IL",
    "Decatur, GA",
    "Takoma Park, MD",
    "Fremantle, AU",
    "Hampstead, UK",
    "Kichijoji, JP",
  ],
  "design-district downtown": [
    "San Francisco, CA",
    "Copenhagen, DK",
    "Stockholm, SE",
    "Chicago, IL",
    "Seoul, KR",
    "Milan, IT",
    "Helsinki, FI",
  ],
  "historic cobblestone old-town": [
    "Prague, CZ",
    "Bruges, BE",
    "Edinburgh, UK",
    "Cartagena, CO",
    "Old Montreal, CA",
    "Tallinn, EE",
    "Porto, PT",
  ],
};

// --- Avatar shot style library ---

export type AvatarShotStyle = {
  id: string;
  setting: string;
  composition: string;
  lighting: string;
  style: string;
};

export const AVATAR_SHOT_STYLES: AvatarShotStyle[] = [
  {
    id: "iphone_selfie",
    setting:
      "indoors in a casual home setting, shallow out-of-focus background",
    composition:
      "chest-up iPhone front-camera selfie, arm partially visible holding the phone, subject slightly off-center",
    lighting: "soft natural daylight from a nearby window",
    style:
      "candid smartphone photo, mild front-camera distortion, slight grain",
  },
  {
    id: "mirror_selfie",
    setting:
      "in front of a full-length mirror in a bedroom or hallway, everyday clothing",
    composition:
      "chest-up mirror selfie, smartphone partially visible in one hand",
    lighting: "warm indoor lamp light mixed with a bit of ambient daylight",
    style: "honest phone-camera mirror selfie, natural and unposed",
  },
  {
    id: "outdoor_candid",
    setting:
      "outside on a quiet street or small park, blurred trees or buildings in the background",
    composition:
      "waist-up candid portrait, subject slightly off-center, relaxed posture",
    lighting: "soft overcast daylight or dappled afternoon sun",
    style:
      "35mm film look with natural color, candid expression caught mid-thought",
  },
  {
    id: "window_light_indoor",
    setting:
      "indoors by a large window, simple room with a plant or books softly blurred behind",
    composition: "close chest-up portrait, three-quarter angle",
    lighting: "soft directional window light, subtle shadows on the face",
    style: "quiet documentary portrait, 50mm lens at f/2.0, faint film grain",
  },
  {
    id: "golden_hour_park",
    setting:
      "in a park or open outdoor area during golden hour, warm sunlit haze",
    composition: "waist-up candid portrait, subject centered but not rigid",
    lighting: "warm low-angle golden-hour sunlight backlighting the hair",
    style: "35mm film feel, slight haze, natural skin tones",
  },
];

// --- Showcase scene library ---

/**
 * High-level category used by the slot picker to enforce visual diversity
 * across a single profile's grid (never pick 3 indoor_cozy scenes, etc.).
 * Kept as a plain string union here instead of importing from `profileGen/types`
 * to avoid a circular import across the generated action bundle.
 */
export type ShowcaseSceneCategory =
  | "indoor_cozy"
  | "outdoor_urban"
  | "social"
  | "activity"
  | "travel"
  | "creative"
  | "night_social"
  | "selfie";

/**
 * How "swipe-stopping" a scene is on a dating app. Used by
 * `pickShowcaseScenes` to guarantee every grid contains at least one
 * flirty-or-bold scene (swipe hook) rather than an all-cozy grid.
 *
 *  - `bold`   : body-forward / confident / going-out / activewear.
 *  - `flirty` : flattering, intimate, socially-confident; not overtly sexy.
 *  - `casual` : cozy / creative / quiet lifestyle scenes.
 */
export type SceneBoldness = "casual" | "flirty" | "bold";

// Keep the moment, location and light together so even retries describe one plausible photo.
export type ShowcaseScene = {
  id: string;
  category: ShowcaseSceneCategory;
  boldness: SceneBoldness;
  moment: string;
  interestAffinity?: string[];
  vibeAffinity?: string[];
};

export const SHOWCASE_SCENES: ShowcaseScene[] = [
  {
    id: "hobby_lifestyle",
    category: "activity",
    boldness: "casual",
    moment:
      "Taking a breather after a hobby class by the open doorway, in soft daylight.",
    interestAffinity: ["Pottery", "Film Photography", "Language Learning"],
  },
  {
    id: "park_rooftop_day",
    category: "outdoor_urban",
    boldness: "casual",
    moment:
      "Pausing on a neighborhood park path in the open shade of a tree, sun on the path behind.",
  },
  {
    id: "night_cozy_bar",
    category: "night_social",
    boldness: "flirty",
    moment:
      "Leaning back in a corner booth during a conversation, softly lit by a nearby wall lamp.",
  },
  {
    id: "travel_cobblestone",
    category: "travel",
    boldness: "casual",
    moment:
      "Mid-stride along a narrow old town lane, morning light bouncing off the walls.",
    interestAffinity: ["Travel", "Thrifting"],
  },
  {
    id: "with_friends",
    category: "social",
    boldness: "casual",
    moment:
      "At a weekend lunch with friends just outside the frame, leaning in across the table in window light.",
  },
  {
    id: "activity_gym_climb",
    category: "activity",
    boldness: "bold",
    moment:
      "Catching a breath after exercise, shoulders loose in indirect daylight.",
    interestAffinity: [
      "Gym",
      "Bouldering",
      "Yoga",
      "Cycling",
      "Tennis",
      "Surfing",
      "Skateboarding",
      "Running Clubs",
      "Salsa Dancing",
    ],
  },
  {
    id: "doorstep_selfie",
    category: "selfie",
    boldness: "bold",
    moment:
      "A quick front-camera selfie on the doorstep before heading out, in bright shade. The phone stays outside the frame.",
  },
  {
    id: "cafe_food_candid",
    category: "indoor_cozy",
    boldness: "flirty",
    moment:
      "Sitting opposite the camera at a neighborhood cafe, soft side light from the front window.",
    interestAffinity: ["Coffee", "Matcha"],
  },
  {
    id: "getting_ready_candid",
    category: "selfie",
    boldness: "flirty",
    moment:
      "Ready for dinner, pausing in a hallway with evening light spilling in from the next room.",
  },
  {
    id: "cozy_reading_indoor",
    category: "indoor_cozy",
    boldness: "casual",
    moment:
      "Settled into the corner of a sofa during a reading break, overcast daylight through a side window.",
    interestAffinity: ["Books", "Journaling"],
  },
  {
    id: "roadtrip_car",
    category: "travel",
    boldness: "casual",
    moment:
      "Leaning against a parked car at a roadside overlook, soft afternoon daylight.",
    interestAffinity: ["Road Trips", "Hiking"],
  },
  {
    id: "rooftop_event",
    category: "night_social",
    boldness: "flirty",
    moment:
      "On a rooftop terrace after dinner with the last of the evening sky lighting the face.",
  },
  {
    id: "water_beach_dock",
    category: "travel",
    boldness: "bold",
    moment:
      "Walking along the waterfront in a light breeze, with even light from a cloudy sky.",
    interestAffinity: ["Surfing", "Scuba Diving"],
    vibeAffinity: ["coastal", "clean-girl", "soft-minimal", "Y2K"],
  },
  {
    id: "farmers_market",
    category: "outdoor_urban",
    boldness: "casual",
    moment:
      "Between stalls at a weekend produce market, in the shade of a canvas awning.",
    interestAffinity: ["Farmers Markets", "Cooking"],
  },
  {
    id: "creative_workspace",
    category: "creative",
    boldness: "casual",
    moment:
      "Taking a break beside a workbench in a small studio, with daylight from a high window.",
  },
  {
    id: "with_pet",
    category: "indoor_cozy",
    boldness: "casual",
    moment:
      "Relaxing on the sofa with a sleeping cat on the back cushion, in soft morning light.",
  },
  {
    id: "bookstore_browse",
    category: "creative",
    boldness: "casual",
    moment:
      "Pausing near the window of a small bookshop, daylight on the face and shelves softly out of focus behind.",
    interestAffinity: ["Books", "Reading"],
  },
  {
    id: "art_gallery_wander",
    category: "creative",
    boldness: "casual",
    moment:
      "Stepping into a quiet gallery room, with soft skylight reflected off the pale walls.",
    interestAffinity: ["Art", "Film Photography"],
  },
  {
    id: "kitchen_cooking",
    category: "indoor_cozy",
    boldness: "casual",
    moment:
      "Leaning back against the kitchen counter while dinner cooks, lit by a window to one side.",
    interestAffinity: ["Cooking", "Baking Sourdough"],
  },
  {
    id: "train_window",
    category: "travel",
    boldness: "casual",
    moment:
      "Seated across from the photographer on a train, passing fields blurred outside in daylight.",
  },
  {
    id: "picnic_park",
    category: "outdoor_urban",
    boldness: "flirty",
    moment:
      "Sitting on a picnic blanket in the shade, with a sunlit lawn in the distance.",
  },
  {
    id: "dance_studio_class",
    category: "activity",
    boldness: "bold",
    moment:
      "Cooling down between songs in a dance studio, tall windows giving soft side light.",
    interestAffinity: [
      "Salsa Dancing",
      "Yoga",
      "Pilates",
      "Ballet",
      "Barre",
      "Dance",
    ],
  },
  {
    id: "street_night_city",
    category: "night_social",
    boldness: "flirty",
    moment:
      "Waiting on a sidewalk after dark, face lit by light spilling from a restaurant window.",
  },
  {
    id: "record_shop_vintage",
    category: "creative",
    boldness: "casual",
    moment:
      "Listening to music in a neighborhood record shop, window light on the face and soft rows of vinyl behind.",
    interestAffinity: [
      "Vinyl",
      "Vinyl Records",
      "Music",
      "Live Music",
      "Record Collecting",
      "Concerts",
    ],
  },
];

// --- Bio quality filters ---

export const BANNED_BIO_PHRASES = [
  "adventure",
  "foodie",
  "wanderlust",
  "fluent in sarcasm",
  "partner in crime",
  "good vibes",
  "live laugh love",
  "looking for my person",
  "probably overthinking this",
];

export const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "have",
  "has",
  "just",
  "any",
  "all",
  "you",
  "your",
  "mine",
  "our",
  "are",
  "not",
  "but",
  "too",
  "very",
  "really",
  "love",
  "like",
  "about",
  "some",
  "what",
  "when",
  "then",
  "than",
  "also",
  "can",
  "will",
  "would",
  "could",
  "been",
  "being",
  "here",
  "there",
  "their",
  "they",
  "them",
  "who",
  "which",
  "how",
  "where",
  "because",
  "always",
  "never",
  "stuff",
  "things",
]);

// NOTE: intentionally avoid naming specific skin features here. Phrases like
// "avoid excessive blemishes or acne" or "avoid dull or tired-looking skin"
// prime the model to consider those features in the first place and often
// produce the opposite effect (over-smoothed plastic skin, or amplified
// freckles/marks). The rest of the list targets pure image-quality issues.
export const INLINE_NEGATIVES =
  "NEGATIVE PROMPTS: NO extra fingers or distorted hands, NO text or watermarks.";
