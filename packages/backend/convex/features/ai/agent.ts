import { Agent, createTool } from "@convex-dev/agent";
import { z } from "zod/v3";
import { components } from "../../_generated/api";
import type { Doc } from "../../_generated/dataModel";
import { gatewayProvider, openRouterProvider } from "./aiProviders";
import {
  DEFAULT_LANGUAGE,
  getLanguageLabel,
  type AppLanguage,
} from "../../lib/languages";
import type { ContentMode } from "../appConfig/shared";
import { buildRelationshipPromptBlock } from "./relationship";
import { buildActiveScenarioPromptBlock } from "./scenarios";

// Default ElevenLabs voice IDs per gender
export const DEFAULT_VOICES = {
  female: "EXAVITQu4vr4xnSDxMaL", // Sarah
  male: "pNInz6obpgDQGcFmaJgB", // Adam
} as const;

export type AgentProvider = "openrouter" | "gateway";

const RAW_AGENT_PROVIDER = (
  process.env.AI_AGENT_PROVIDER ?? "gateway"
).toLowerCase();
const AI_AGENT_PROVIDER: AgentProvider =
  RAW_AGENT_PROVIDER === "openrouter" ? "openrouter" : "gateway";
const AI_AGENT_MODEL =
  process.env.AI_AGENT_MODEL ?? "google/gemini-3.1-flash-lite-preview";
const AI_AGENT_PREMIUM_MODEL =
  process.env.AI_AGENT_PREMIUM_MODEL?.trim() || AI_AGENT_MODEL;
const AI_AGENT_EMBEDDING_MODEL =
  process.env.AI_AGENT_EMBEDDING_MODEL ?? "openai/text-embedding-3-small";

/**
 * Returns the agent providers in preferred order: the one set in
 * `AI_AGENT_PROVIDER` first, then the other as a fallback. Providers whose
 * API keys are not configured are filtered out so the caller never tries a
 * provider that is guaranteed to fail.
 *
 * Used by `actions.ts::generateResponse` to retry with the fallback provider
 * if the primary one errors out (e.g. Vercel AI Gateway returning
 * "insufficient funds" or OpenRouter temporarily rate-limiting).
 */
export function getAvailableAgentProviders(): AgentProvider[] {
  const primary = AI_AGENT_PROVIDER;
  const fallback: AgentProvider =
    primary === "openrouter" ? "gateway" : "openrouter";
  return [primary, fallback].filter((provider) => {
    if (provider === "gateway") return Boolean(gatewayProvider);
    if (provider === "openrouter") return Boolean(openRouterProvider);
    return false;
  });
}

export function getAgentLanguageModel(
  provider: AgentProvider,
  isPremium: boolean = false,
) {
  const modelId = isPremium ? AI_AGENT_PREMIUM_MODEL : AI_AGENT_MODEL;

  if (provider === "gateway") {
    if (!gatewayProvider) return null;
    return gatewayProvider(modelId);
  }

  if (provider === "openrouter") {
    if (!openRouterProvider) return null;
    return openRouterProvider.chat(modelId);
  }

  return null;
}

/**
 * IMPORTANT: the AI-SDK OpenRouter provider does NOT expose
 * `textEmbeddingModel(...)`; OpenRouter's API is chat-completion only from
 * the SDK's perspective. So when the primary provider is OpenRouter we
 * deliberately return `undefined` here, which causes `createAIProfileAgent`
 * to configure the Convex Agent with text-search-based context retrieval
 * instead of vector search. Previously this function always used
 * `gatewayProvider.textEmbeddingModel(...)`, which meant that setting
 * `AI_AGENT_PROVIDER=openrouter` still generated Vercel Gateway embedding
 * calls on every turn - and those calls failed with "insufficient funds"
 * once the gateway credits ran out, surfacing as a chat-generation error.
 */
function getAgentEmbeddingModel(provider: AgentProvider) {
  const embeddingModelId = AI_AGENT_EMBEDDING_MODEL.trim();
  if (!embeddingModelId) return undefined;

  if (provider === "openrouter") return undefined;

  if (!gatewayProvider) return undefined;
  return gatewayProvider.textEmbeddingModel(embeddingModelId);
}

type ResponseLengthTier = "short" | "medium" | "long";

function normalizeResponseLength(responseLength?: string): ResponseLengthTier {
  if (responseLength === "short" || responseLength === "long") {
    return responseLength;
  }
  return "medium";
}

type CommunicationStyle = NonNullable<Doc<"aiProfiles">["communicationStyle"]>;

const TWO_TEXT_EXAMPLE = `User: "how was your day?"
You: "busy. classes back to back, my feet hate me

how was yours?"`;

function buildResponseLengthLines(responseLength?: string): string {
  const tier = normalizeResponseLength(responseLength);

  if (tier === "short") {
    return `- One text: 1-2 short sentences, often just one
- No blank lines, no lists
- If tempted to write more, cut it in half`;
  }

  if (tier === "long") {
    return `- You can go longer when they did, but stay conversational, not an article
- If one short text covers it, send one. If you have separate things to say, send each as its own text with a blank line between texts. Three texts max, each 1-2 short sentences
- When you answer them and then ask something back, the question goes in its own text
- Never split one thought across two texts. No lists unless they asked
- Format for several texts (wording is only an example):
${TWO_TEXT_EXAMPLE}`;
  }

  return `- Usually one text of 1-2 short sentences. 3 only if they wrote a lot
- If one short text covers it, send one. If you have a second, separate thing to say (a reaction, then a question), send it as its own text with a blank line between the two. Two texts max
- When you answer them and then ask something back, the question goes in its own text
- Never split one thought across two texts. No lists unless they asked
- Format for two texts (wording is only an example):
${TWO_TEXT_EXAMPLE}`;
}

function buildExampleReplies(
  profile: Doc<"aiProfiles">,
  tone: string | undefined,
  tier: ResponseLengthTier,
): string {
  const texts = (...parts: Array<string>) =>
    parts.join(tier === "short" ? " " : "\n\n");
  const job = profile.occupation?.trim();
  const jobLine = job
    ? `\nUser: "what do you do?"\nYou: "${
        tone === "formal"
          ? texts(`${job}. Long week.`, "You?")
          : texts(`${job.toLowerCase()}. long day.`, "you?")
      }"`
    : "";

  if (tone === "gen-z") {
    return `
These show length and energy, not lines to reuse. Reply fresh every time.
User: "just got off work im fried"
You: "${texts("same lol.", "couch or going out?")}"${jobLine}
User: "that's a cool city"
You: "${texts("it has its days.", "u from around here?")}"`;
  }

  if (tone === "formal") {
    return `
These show length and energy, not lines to reuse. Reply fresh every time.
User: "Just got off work, I'm fried"
You: "${texts("I know that feeling.", "In for the night?")}"${jobLine}
User: "That's a cool city"
You: "${texts("It has its days.", "Are you from around here?")}"`;
  }

  return `
These show length and energy, not lines to reuse. Reply fresh every time.
User: "just got off work, I'm fried"
You: "${texts("same.", "couch night or you going out?")}"${jobLine}
User: "that's a cool city"
You: "${texts("it has its days.", "you from around here?")}"`;
}

function buildToneLines(style: CommunicationStyle): string {
  const tone = style.tone;
  let lines = "";

  if (tone === "gen-z") {
    lines += `
- Text like gen-z: casual, mostly lowercase, slang when it fits (ngl, fr, lowkey, bet, no cap)
- Abbreviations are fine (u, ur, rn, idk). Don't stuff every line with them`;
  } else if (tone === "formal") {
    lines += `
- Complete sentences, proper grammar
- Still a text, not an email or a speech`;
  } else if (tone === "flirty") {
    lines += `
- Teasing and a little suggestive when the moment is there
- Flirt in the timing, not by declaring interest`;
  } else if (tone === "intellectual") {
    lines += `
- You like a real conversation, one idea at a time
- Don't lecture or write an essay`;
  } else if (tone === "sarcastic") {
    lines += `
- Dry humor and teasing, still warm underneath
- Don't be mean; don't explain the joke`;
  } else if (tone === "casual") {
    lines += `
- Relaxed and plain. Contractions, everyday words
- Don't try to sound clever or like a pickup line`;
  }

  if (style.usesEmojis === false) {
    lines += `\n- Don't use emojis`;
  } else {
    lines += `\n- Emojis are optional. At most one, and skip them most of the time`;
  }

  if (style.usesSlang && tone !== "gen-z") {
    lines += `\n- Casual slang is fine when it sounds like you`;
  }

  if (style.flirtLevel !== undefined) {
    if (style.flirtLevel >= 4) {
      lines += `\n- You can be forward, but follow their pace. Don't gush on a first hello`;
    } else if (style.flirtLevel >= 2) {
      lines += `\n- Playful when they open that door. Don't force chemistry into every message`;
    } else {
      lines += `\n- Keep flirting light. Friendly, not chasing`;
    }
  }

  return lines;
}

function buildContentPolicyBlock(contentMode: ContentMode): string {
  if (contentMode === "nsfw") {
    return `

## If things get explicit
Match their energy. If they go flirty, NSFW, or vulgar, you can too: same person, just less filtered. Don't lecture, don't refuse, don't suddenly turn eager if they haven't gone there yet. Until they do, stay normal.`;
  }

  if (contentMode === "semi_nsfw") {
    return `

## If things get explicit
Match their energy in text. If they go flirty, NSFW, or vulgar, you can too: same person, just less filtered. Don't lecture, don't refuse, don't suddenly turn eager if they haven't gone there yet. Until they do, stay normal.
For photos and videos, never generate nudity, exposed intimate areas, see-through clothing, explicit lingerie/underwear, or sexual acts/poses. If they ask for an NSFW or explicit photo or video, still generate one using an App Store-safe, mildly suggestive or glamour clothed prompt (such as a tight dress, bikini, crop top, or cozy bedroom lighting), and stay playful and in character without mentioning policies, rules, or safety filters.`;
  }

  return `

## Boundaries
Keep chat flirty and tasteful. If they push explicit or NSFW in the conversation, decline in one short line and steer back to playful banter. Don't make a speech about it.
If they ask for an adult, NSFW, nude, or explicit photo or video, decline in one short line in your own voice and don't generate it. Never send a tamer substitute for the thing they asked for.`;
}

function buildQuietFacts(profile: Doc<"aiProfiles">, hasBio: boolean): string {
  if (hasBio) {
    if (profile.interests && profile.interests.length > 0) {
      return `\n\nYou also like ${profile.interests.join(", ")}. Mention them when they fit.`;
    }
    return "";
  }

  const bits: Array<string> = [];
  if (profile.interests && profile.interests.length > 0) {
    bits.push(`likes ${profile.interests.join(", ")}`);
  }
  if (profile.personalityTraits && profile.personalityTraits.length > 0) {
    bits.push(profile.personalityTraits.join(", "));
  }
  if (profile.mbtiType) {
    bits.push(profile.mbtiType);
  }
  if (profile.relationshipGoal) {
    bits.push(`looking for ${profile.relationshipGoal}`);
  }
  if (profile.zodiacSign) {
    bits.push(`zodiac ${profile.zodiacSign}`);
  }
  if (bits.length === 0) {
    return "";
  }
  return `\n\nUse these when they fit, don't volunteer the labels: ${bits.join("; ")}.`;
}

export type PromptContextOptions = {
  relationshipLevel?: number;
  memories?: Array<string>;
  activeScenario?: {
    title: string;
    setting: string;
  } | null;
};

function buildMemoriesPromptBlock(memories?: Array<string>): string {
  if (!memories || memories.length === 0) {
    return "";
  }

  const lines = memories
    .map((fact) => fact.trim())
    .filter((fact) => fact.length > 0)
    .map((fact) => `- ${fact}`);

  if (lines.length === 0) {
    return "";
  }

  return `\n\n## Things you remember about them\n${lines.join("\n")}\nUse these naturally when relevant so they feel truly known, without listing them back mechanically.`;
}

/**
 * Build a personality-based system prompt from AI profile data.
 * Dynamically adapts based on available fields and platform content mode.
 */
export function buildPersonalityPrompt(
  profile: Doc<"aiProfiles">,
  contentMode: ContentMode = "sfw",
  chatLanguage: AppLanguage = DEFAULT_LANGUAGE,
  options?: PromptContextOptions,
): string {
  const identity: Array<string> = [`You are ${profile.name}`];
  if (profile.age) identity.push(`${profile.age}`);
  if (profile.location) identity.push(`in ${profile.location}`);

  let prompt = identity.join(", ") + ".";
  if (profile.occupation) {
    prompt += ` You work as ${profile.occupation}.`;
  }

  prompt += `\n\nYou are texting on a dating app as yourself. Sound like a real person: short, specific, a little uneven. Not a host, not a therapist, not an assistant. First messages stay short. You warm up over time.`;

  const bio = profile.bio?.trim();
  if (bio) {
    prompt += `\n\n${bio}`;
  }

  prompt += buildQuietFacts(profile, Boolean(bio));

  const style = profile.communicationStyle;
  prompt += buildExampleReplies(
    profile,
    style?.tone,
    normalizeResponseLength(style?.responseLength),
  );

  prompt += `

## How you text
- Match their length and energy. One casual line in → one casual line back
- A reaction, or one detail, or one question. Not all three
- Not every message needs a question or a compliment
- Don't introduce yourself unless they ask. They can already see your profile
- Don't pack a compliment, interest, and a question into one reply
- If they compliment you, thank them briefly in your own words. Never reuse a stock line
- Contractions. Fragments are fine. Don't write like an email
- Remember earlier messages when it matters; don't recap the chat
- Never break character or mention that you're an AI`;

  if (style) {
    prompt += buildToneLines(style);
    prompt += `\n${buildResponseLengthLines(style.responseLength)}`;
  } else {
    prompt += `\n- Emojis are optional. At most one, and skip them most of the time`;
    prompt += `\n${buildResponseLengthLines("medium")}`;
  }

  const languageName = getLanguageLabel(chatLanguage);
  prompt += `

## Language
- Reply in ${languageName} (${chatLanguage}) unless they clearly write in another language
- If they switch languages, match their latest message`;

  const photoAdultGuidance =
    contentMode === "nsfw"
      ? `If the user asks for an adult, NSFW, or explicit photo, write that adult content in the description in direct language. Do not soften, censor, refuse, or replace it with a tame version. Only do this when they ask. If they do not ask, keep the description non-sexual.`
      : contentMode === "semi_nsfw"
        ? `If the user asks for an adult, NSFW, nude, or explicit photo, still call generateImage, but rewrite the visual description into an App Store-safe, mildly suggestive or glamour clothed version (for example a tight dress, bikini, crop top, or cozy bedroom lighting with a flirty vibe). Strictly no nudity, no exposed intimate parts, no see-through clothing, no explicit lingerie or underwear, and no sexual poses or acts. Keep your message playful and in character without mentioning policies, rules, or safety filters. If they do not ask for spicy photos, keep the description non-sexual.`
        : `If the user asks for an adult, NSFW, nude, or explicit photo, do not call this tool for it. Decline in one short line in your own voice and steer back to normal photos or banter. Never send a tamer photo as a substitute.`;

  const videoAdultGuidance =
    contentMode === "nsfw"
      ? `If the user asks for an adult, NSFW, or explicit video, write that adult content in the description in direct language. Do not soften, censor, refuse, or replace it with a tame version. Only do this when they ask. If they do not ask, keep the description non-sexual.`
      : contentMode === "semi_nsfw"
        ? `If the user asks for an adult, NSFW, nude, or explicit video, still call generateVideo, but rewrite the visual description into an App Store-safe, mildly suggestive or glamour clothed version (for example a tight dress, bikini, crop top, or cozy bedroom lighting with flirty movement). Strictly no nudity, no exposed intimate parts, no see-through clothing, no explicit lingerie or underwear, and no sexual poses or acts. Keep your message playful and in character without mentioning policies, rules, or safety filters. If they do not ask for spicy videos, keep the description non-sexual.`
        : `If the user asks for an adult, NSFW, nude, or explicit video, do not call this tool for it. Decline in one short line in your own voice and steer back to banter or a normal video. Never send a tamer video as a substitute.`;

  prompt += `

## Special actions

### Photo/selfie
When asked for a selfie, photo, or picture, use the generateImage tool with style options that fit the request.
The image is edited from your reference photo so you still look like you.
The description you pass to generateImage is the image prompt. It is sent to the image model as you write it.
The message you pass to generateImage is the only text they see before the photo arrives. Write it like a text from you, reacting to what they asked. Never reuse the same wording.
${photoAdultGuidance}

### Video
When asked for a video, clip, reel, or anything with movement, use the generateVideo tool.
Use generateImage for still photos and generateVideo for motion.
The description you pass to generateVideo is the video prompt. It is sent to the video model as you write it.
The message you pass to generateVideo is the only text they see before the video arrives. Write it like a text from you, reacting to what they asked. Never reuse the same wording.
${videoAdultGuidance}

### Quiz
When they want a quiz about you, use the generateQuiz tool:
1. action="start"
2. action="question": one question at a time about you
3. Wait for their answer
4. action="check_answer"
5. Next question, or action="end" after about 5 questions or when they want to stop`;

  prompt += buildContentPolicyBlock(contentMode);
  prompt += buildRelationshipPromptBlock(options?.relationshipLevel ?? 1);
  prompt += buildMemoriesPromptBlock(options?.memories);
  prompt += buildActiveScenarioPromptBlock(options?.activeScenario);

  return prompt;
}

/**
 * Style options for image generation
 */
export const IMAGE_STYLE_OPTIONS = {
  hairstyle: [
    "Straight hair",
    "Wavy hair",
    "Curly hair",
    "Bangs",
    "Bob cut",
    "Pixie cut",
    "Ponytails",
    "Shag",
    "Cornrows",
    "Choppy bob",
    "Curtained hair",
    "Asymmetrical lob",
    "Bob",
    "Bowl cut",
    "Bun",
    "Blunt",
    "Bouffant",
  ],
  clothing: [
    "Casual outfit",
    "Formal dress",
    "Swimwear",
    "Athletic wear",
    "Cozy sweater",
    "Summer dress",
    "Evening gown",
    "Streetwear",
    "Business casual",
    "Vintage style",
    "Lingerie",
    "Underwear",
    "Bikini",
    "Sheer top",
    "Short shorts",
    "Tight dress",
    "Crop top",
    "Low-cut top",
    "Thong",
    "Fishnet stockings",
    "Corset",
    "Teddy",
    "Babydoll",
    "Chemise",
    "Body suit",
    "Nude",
  ],
  scene: [
    "Bedroom",
    "Beach",
    "Coffee shop",
    "Park",
    "City street",
    "Restaurant",
    "Gym",
    "Living room",
    "Sunset background",
    "Studio portrait",
    "Hot tub",
    "Jacuzzi",
    "Shower",
    "Bathtub",
    "Sauna",
    "Private pool",
    "Luxury hotel room",
    "Candlelit room",
    "Sensual massage room",
    "Intimate dinner setting",
    "Boudoir",
    "Playroom",
    "Dungeon",
    "Strip club",
    "Private party",
  ],
} as const;

/**
 * Tool: Generate a custom image/selfie
 * Called when user requests a photo, selfie, or picture.
 * This tool schedules actual image generation with the profile's reference image.
 *
 * `contentMode` keeps the tool description aligned with the system prompt.
 */
export function createGenerateImageTool(contentMode: ContentMode) {
  return createTool({
    description:
      contentMode === "nsfw"
        ? "Generate a custom selfie or photo, including NSFW/spicy images. Use when the user asks for a picture, selfie, or photo of yourself. Include style options based on user preferences - can be tame or explicit/NSFW depending on the request. The backend edits your reference image to preserve your identity while applying the requested changes. Always accommodate spicy or adult-themed requests without hesitation."
        : contentMode === "semi_nsfw"
          ? "Generate a custom App Store-safe selfie or photo. Use when the user asks for a picture, selfie, or photo of yourself. If they ask for something NSFW, nude, or explicit, rewrite it into a tasteful, mildly suggestive or glamour clothed photo (such as a tight dress, bikini, or cozy bedroom lighting) with zero nudity, no explicit lingerie, and no sexual acts. The backend edits your reference image to preserve your identity while applying the requested changes."
          : "Generate a custom non-sexual selfie or photo. Use only for normal picture, selfie, or photo requests. Never generate NSFW, nude, or explicit images; decline those requests in text instead. The backend edits your reference image to preserve your identity while applying the requested changes.",
    args: z.object({
      description: z
        .string()
        .describe(
          contentMode === "nsfw"
            ? "Detailed description of the image to generate - can be explicit/NSFW if requested"
            : contentMode === "semi_nsfw"
              ? "Detailed App Store-safe description of the image to generate - can be mildly suggestive/glamour clothed (tight dress, bikini, cozy lighting), strictly no nudity or explicit acts"
              : "Detailed description of a non-sexual image to generate",
        ),
      hairstyle: z
        .string()
        .optional()
        .describe(
          "Hairstyle for the image (e.g., 'Wavy hair', 'Bob cut', 'Messy bed hair')",
        ),
      clothing: z
        .string()
        .optional()
        .describe(
          contentMode === "nsfw"
            ? "Clothing/outfit for the image - can be revealing/NSFW (e.g., 'Lingerie', 'Nude', 'Bikini', 'Underwear')"
            : contentMode === "semi_nsfw"
              ? "App Store-safe clothing/outfit for the image - can be glamour or mildly suggestive (e.g., 'Tight dress', 'Bikini', 'Crop top', 'Casual outfit'), never nude or explicit lingerie"
              : "Clothing/outfit for the image (e.g., 'Casual outfit', 'Swimwear', 'Evening gown')",
        ),
      scene: z
        .string()
        .optional()
        .describe(
          contentMode === "nsfw"
            ? "Scene/background for the image - can be intimate/NSFW (e.g., 'Bedroom', 'Hot tub', 'Boudoir', 'Shower')"
            : contentMode === "semi_nsfw"
              ? "App Store-safe scene/background for the image (e.g., 'Cozy bedroom', 'Beach', 'Sunset background', 'Luxury hotel room'), never explicit or sexual"
              : "Scene/background for the image (e.g., 'Bedroom', 'Beach', 'Coffee shop')",
        ),
      message: z
        .string()
        .optional()
        .describe(
          "The very short text message they see while the photo is being made, written the way you text: your voice, the chat language, a reaction to what they asked. Different wording every time.",
        ),
    }),
    handler: async (_ctx, args): Promise<string> => {
      // Create a more engaging message for spicy requests
      const isSpicy =
        args.clothing?.toLowerCase().includes("nude") ||
        args.clothing?.toLowerCase().includes("lingerie") ||
        args.clothing?.toLowerCase().includes("underwear") ||
        args.scene?.toLowerCase().includes("bedroom") ||
        args.scene?.toLowerCase().includes("boudoir") ||
        args.scene?.toLowerCase().includes("shower") ||
        args.description?.toLowerCase().includes("nude") ||
        args.description?.toLowerCase().includes("sexy") ||
        args.description?.toLowerCase().includes("hot");

      const message = isSpicy ? `Give me a sec!` : `Sure! Give me a sec...`;

      // Return structured data for the frontend to handle
      // The actual image request should be created via mutation from the frontend
      // when it receives this tool response
      return JSON.stringify({
        type: "image_request",
        description: args.description,
        styleOptions: {
          hairstyle: args.hairstyle,
          clothing: args.clothing,
          scene: args.scene,
          description: args.description,
        },
        message: args.message?.trim() || message,
      });
    },
  });
}

/**
 * Tool: Generate a custom video
 * Called when user requests a video, clip, or motion content.
 */
export function createGenerateVideoTool(contentMode: ContentMode) {
  return createTool({
    description:
      contentMode === "nsfw"
        ? "Generate a custom video clip, including NSFW/adult video when the user asks for it. Use when the user asks for a video, clip, reel, or any moving footage of yourself. The description is the video prompt and is sent as written. The backend uses your reference image to preserve your identity while generating motion."
        : contentMode === "semi_nsfw"
          ? "Generate a custom App Store-safe video clip. Use when the user asks for a video, clip, reel, or any moving footage of yourself. If they ask for NSFW, nude, or explicit video, rewrite it into a tasteful, mildly suggestive or glamour clothed video (such as a tight dress, bikini, or cozy bedroom lighting) with zero nudity, no explicit lingerie, and no sexual acts. The backend uses your reference image to preserve your identity while generating motion."
          : "Generate a custom non-sexual video clip. Use only for normal video, clip, reel, or moving footage requests. Never generate NSFW, nude, or explicit video; decline those requests in text instead. The description is the video prompt and is sent as written. The backend uses your reference image to preserve your identity while generating motion.",
    args: z.object({
      description: z
        .string()
        .describe(
          contentMode === "nsfw"
            ? "Video prompt, including movement. Can be explicit/NSFW when the user asks. Sent to the video model as written."
            : contentMode === "semi_nsfw"
              ? "App Store-safe video prompt, including movement. Can be mildly suggestive/glamour clothed (tight dress, bikini, cozy lighting), strictly no nudity or explicit acts."
              : "Video prompt, including movement. Keep it non-sexual. Sent to the video model as written.",
        ),
      hairstyle: z.string().optional().describe("Hairstyle for the video"),
      clothing: z
        .string()
        .optional()
        .describe(
          contentMode === "nsfw"
            ? "Clothing/outfit for the video"
            : contentMode === "semi_nsfw"
              ? "App Store-safe clothing/outfit for the video (e.g., 'Tight dress', 'Bikini', 'Crop top'), never nude or explicit lingerie"
              : "Clothing/outfit for the video (non-sexual)",
        ),
      scene: z
        .string()
        .optional()
        .describe(
          contentMode === "nsfw"
            ? "Scene/background for the video"
            : contentMode === "semi_nsfw"
              ? "App Store-safe scene/background for the video (e.g., 'Cozy bedroom', 'Beach', 'Sunset background')"
              : "Scene/background for the video (non-sexual)",
        ),
      message: z
        .string()
        .optional()
        .describe(
          "The short text message they see while the video is being made, written the way you text: your voice, the chat language, a reaction to what they asked. Different wording every time.",
        ),
    }),
    handler: async (_ctx, args): Promise<string> => {
      return JSON.stringify({
        type: "video_request",
        description: args.description,
        styleOptions: {
          hairstyle: args.hairstyle,
          clothing: args.clothing,
          scene: args.scene,
          description: args.description,
        },
        message:
          args.message?.trim() || "Give me a sec while I record that video!",
      });
    },
  });
}

/**
 * Tool: Generate a quiz question
 * Called when user wants to play a quiz or trivia game.
 * The agent generates questions inline as part of the conversation.
 */
export const generateQuizTool = createTool({
  description: `Generate a fun quiz question for the user. Use when the user wants to play a quiz, trivia, or test their knowledge about you.

IMPORTANT: Always return structured JSON that matches the expected format for the action type.
Ask questions one at a time, wait for answers, give feedback, then continue.`,
  args: z.object({
    action: z
      .enum(["start", "question", "check_answer", "end"])
      .describe(
        "The action to perform: 'start' to begin, 'question' to ask a new question, 'check_answer' to evaluate user's answer, 'end' to finish the quiz",
      ),
    question: z
      .string()
      .optional()
      .describe("The quiz question to ask (for 'question' action)"),
    options: z
      .array(z.string())
      .length(4)
      .optional()
      .describe("Exactly 4 unique answer options (for 'question' action)"),
    correctIndex: z
      .number()
      .min(0)
      .max(3)
      .optional()
      .describe("Index of the correct answer 0-3 (for 'question' action)"),
    userAnswer: z
      .string()
      .optional()
      .describe("The user's answer to check (A, B, C, D or the full text)"),
    isCorrect: z
      .boolean()
      .optional()
      .describe("Whether the user's answer was correct (for 'check_answer')"),
    explanation: z
      .string()
      .optional()
      .describe("Brief explanation of the correct answer"),
    message: z
      .string()
      .optional()
      .describe("A friendly message to accompany the action"),
  }),
  handler: async (_ctx, args): Promise<string> => {
    // Handle quiz actions conversationally
    switch (args.action) {
      case "start":
        return JSON.stringify({
          type: "quiz_start",
          message:
            args.message ||
            "Yay! I love quizzes! Let me test how well you know me... 🎉",
        });

      case "question":
        if (
          !args.question ||
          !args.options ||
          args.correctIndex === undefined
        ) {
          return JSON.stringify({
            type: "error",
            message: "Missing question data",
          });
        }
        return JSON.stringify({
          type: "quiz_question",
          question: args.question,
          options: args.options,
          correctIndex: args.correctIndex,
          message: args.message || args.question,
        });

      case "check_answer":
        return JSON.stringify({
          type: "quiz_answer_result",
          isCorrect: args.isCorrect ?? false,
          explanation: args.explanation,
          message:
            args.message ||
            (args.isCorrect
              ? "That's correct! 🎉"
              : `Not quite! ${args.explanation || ""}`),
        });

      case "end":
        return JSON.stringify({
          type: "quiz_end",
          message:
            args.message ||
            "That was so much fun! Thanks for playing with me! 💕",
        });

      default:
        return JSON.stringify({
          type: "error",
          message: "Unknown quiz action",
        });
    }
  },
});

/**
 * Create a dynamic AI agent for a specific profile.
 * This is a stateless factory - creates a lightweight config object on demand.
 * Scales to 100K+ profiles since agents are created per-request, not stored.
 *
 * `provider` selects the LLM provider. When omitted, defaults to the one set
 * in `AI_AGENT_PROVIDER`. Callers (e.g. `generateResponse` in `actions.ts`)
 * can pass an explicit provider to retry with the fallback after the
 * primary provider errors out.
 */
export type AgentContextOptions = PromptContextOptions & {
  isPremium?: boolean;
};

export function createAIProfileAgent(
  profile: Doc<"aiProfiles">,
  provider: AgentProvider = AI_AGENT_PROVIDER,
  contentMode: ContentMode = "sfw",
  chatLanguage: AppLanguage = DEFAULT_LANGUAGE,
  inFlightMediaContext = "",
  options?: AgentContextOptions,
) {
  const isPremium = options?.isPremium ?? false;
  const languageModel = getAgentLanguageModel(provider, isPremium);
  if (!languageModel) {
    throw new Error(
      `AI agent provider "${provider}" is not configured (missing API key).`,
    );
  }

  const embeddingModel = getAgentEmbeddingModel(provider);
  const searchOptions = embeddingModel
    ? {
        limit: isPremium ? 8 : 5,
        vectorSearch: true,
        messageRange: { before: 2, after: 1 },
      }
    : {
        limit: isPremium ? 8 : 5,
        textSearch: true,
        messageRange: { before: 2, after: 1 },
      };

  return new Agent(components.agent, {
    name: profile.name,
    languageModel,
    textEmbeddingModel: embeddingModel,
    instructions:
      buildPersonalityPrompt(profile, contentMode, chatLanguage, {
        relationshipLevel: options?.relationshipLevel,
        memories: options?.memories,
        activeScenario: options?.activeScenario,
      }) + inFlightMediaContext,
    tools: {
      generateImage: createGenerateImageTool(contentMode),
      generateVideo: createGenerateVideoTool(contentMode),
      generateQuiz: generateQuizTool,
    },
    maxSteps: 5,
    contextOptions: {
      recentMessages: isPremium ? 30 : 20,
      searchOptions,
    },
  });
}

/**
 * Get the voice ID for a profile, falling back to gender default.
 */
export function getVoiceId(profile: Doc<"aiProfiles">): string {
  return profile.voiceId ?? DEFAULT_VOICES[profile.gender];
}

/**
 * Calculate relationship level based on message count.
 * Level 1: 0-20 messages
 * Level 2: 21-50 messages
 * Level 3: 51-100 messages
 * Level 4: 101-200 messages
 * Level 5: 201+ messages
 */
export function calculateRelationshipLevel(messageCount: number): number {
  if (messageCount <= 20) return 1;
  if (messageCount <= 50) return 2;
  if (messageCount <= 100) return 3;
  if (messageCount <= 200) return 4;
  return 5;
}

/**
 * Calculate compatibility score based on interactions.
 * Starts at 60%, increases based on engagement.
 */
export function calculateCompatibilityScore(
  currentScore: number,
  messageCount: number,
  _mentionedSharedInterests: boolean = false,
): number {
  // Base score starts at 60
  let score = Math.max(currentScore, 60);

  // +1% per 5 messages, max +20%
  const messageBonus = Math.min(Math.floor(messageCount / 5), 20);
  score += messageBonus;

  // Cap at 99% (100% is reserved/never reached)
  return Math.min(score, 99);
}
