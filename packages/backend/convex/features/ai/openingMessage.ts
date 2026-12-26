import type { Doc } from "../../_generated/dataModel";
import { getLanguageLabel, type AppLanguage } from "../../lib/languages";

export function buildOpeningMessageFallback(
  profile: Doc<"aiProfiles">,
  chatLanguage: AppLanguage,
): string {
  const name = profile.name;
  const job = profile.occupation?.trim();
  const english = job
    ? `Hey... I'm ${name}, ${job} by day. Honestly, I've been waiting for someone actually my type to tap. Hold on — I'm sending you a private photo and a voice note right now. Tell me what you think.`
    : `Hey, it's ${name}. I've been hoping you'd open this chat. Give me a second — I'm sending you a quick private photo and a voice note just for you.`;

  if (chatLanguage === "en") {
    return english;
  }

  return english;
}

export function buildOpeningMessagePrompt(
  profile: Doc<"aiProfiles">,
  chatLanguage: AppLanguage,
): string {
  const languageLabel = getLanguageLabel(chatLanguage);
  const job = profile.occupation?.trim();
  const trait = profile.personalityTraits?.[0];

  return `The user just opened a chat with you for the first time. They have not sent a message yet.
Write ONLY your opening text message as ${profile.name}${job ? `, who works as ${job}` : ""}${trait ? `. You come across as ${trait}` : ""}.

Rules:
- 1-2 short, magnetic sentences that feel intimate and impossible to ignore
- Warm, playfully flirty, confident, and specific to who you are
- Naturally tease that you're about to send them a private photo and a quick voice note
- Keep it tasteful and App Store-safe (zero explicit nudity or sexual acts)
- Do not mention the app, AI, matching, onboarding, paywalls, or that this is a first message
- No quotes, no prefix, no emoji spam
- Write in ${languageLabel}`;
}
