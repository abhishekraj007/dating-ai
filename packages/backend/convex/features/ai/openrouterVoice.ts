"use node";

import type { ActionCtx } from "../../_generated/server";
import { r2 } from "../../uploads";

const OPENROUTER_SPEECH_URL = "https://openrouter.ai/api/v1/audio/speech";
const DEFAULT_TTS_MODEL = "google/gemini-2.5-flash-tts";
const FALLBACK_TTS_MODEL = "elevenlabs/eleven-flash-v2.5";

const GEMINI_FEMALE_VOICES = [
  "Aoede",
  "Kore",
  "Leda",
  "Zephyr",
  "Despina",
  "Callirrhoe",
] as const;

const GEMINI_MALE_VOICES = [
  "Puck",
  "Charon",
  "Fenrir",
  "Orus",
  "Enceladus",
  "Achird",
] as const;

const ELEVEN_FEMALE_VOICES = [
  "sarah",
  "bella",
  "jessica",
  "lily",
  "alice",
  "laura",
] as const;

const ELEVEN_MALE_VOICES = [
  "daniel",
  "adam",
  "liam",
  "charlie",
  "chris",
  "will",
] as const;

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function selectVoiceForModel(
  modelId: string,
  gender: "female" | "male",
  profileId: string,
): string {
  const index = hashString(profileId);
  if (modelId.startsWith("elevenlabs/")) {
    const pool =
      gender === "male" ? ELEVEN_MALE_VOICES : ELEVEN_FEMALE_VOICES;
    return pool[index % pool.length];
  }
  const pool = gender === "male" ? GEMINI_MALE_VOICES : GEMINI_FEMALE_VOICES;
  return pool[index % pool.length];
}

function getFormatForModel(modelId: string): {
  responseFormat: "mp3" | "wav";
  contentType: "audio/mpeg" | "audio/wav";
  extension: "mp3" | "wav";
} {
  if (modelId.startsWith("elevenlabs/")) {
    return {
      responseFormat: "mp3",
      contentType: "audio/mpeg",
      extension: "mp3",
    };
  }
  return {
    responseFormat: "wav",
    contentType: "audio/wav",
    extension: "wav",
  };
}

function sanitizeTextForSpeech(text: string): string {
  return text
    .replace(/\*[^*]+\*/g, "")
    .replace(/[_`#>-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 450);
}

function estimateSpeechSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(3, Math.min(30, Math.round(words / 2.4)));
}

async function callOpenRouterSpeechApi(args: {
  apiKey: string;
  model: string;
  voice: string;
  input: string;
  responseFormat: "mp3" | "wav";
}): Promise<Uint8Array | null> {
  const response = await fetch(OPENROUTER_SPEECH_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${args.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: args.model,
      input: args.input,
      voice: args.voice,
      response_format: args.responseFormat,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "unknown");
    console.warn(
      `OpenRouter TTS failed for ${args.model} (${response.status}): ${errorText.slice(0, 240)}`,
    );
    return null;
  }

  const buffer = new Uint8Array(await response.arrayBuffer());
  if (buffer.byteLength <= 256) {
    console.warn(
      `OpenRouter TTS returned unexpectedly tiny audio (${buffer.byteLength} bytes) for ${args.model}`,
    );
    return null;
  }

  return buffer;
}

export async function synthesizeOpenRouterSpeech(args: {
  text: string;
  gender: "female" | "male";
  profileId: string;
}): Promise<{
  audioBuffer: Uint8Array;
  durationSec: number;
  model: string;
  voice: string;
  contentType: "audio/mpeg" | "audio/wav";
  extension: "mp3" | "wav";
} | null> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    console.warn("OpenRouter TTS skipped: OPENROUTER_API_KEY is missing.");
    return null;
  }

  const cleanInput = sanitizeTextForSpeech(args.text);
  if (!cleanInput) {
    return null;
  }

  const primaryModel =
    process.env.AI_VOICE_TTS_MODEL?.trim() || DEFAULT_TTS_MODEL;
  const candidateModels =
    primaryModel === FALLBACK_TTS_MODEL
      ? [primaryModel]
      : [primaryModel, FALLBACK_TTS_MODEL];

  for (const model of candidateModels) {
    const voice = selectVoiceForModel(model, args.gender, args.profileId);
    const format = getFormatForModel(model);
    try {
      const audioBuffer = await callOpenRouterSpeechApi({
        apiKey,
        model,
        voice,
        input: cleanInput,
        responseFormat: format.responseFormat,
      });
      if (audioBuffer) {
        return {
          audioBuffer,
          durationSec: estimateSpeechSeconds(cleanInput),
          model,
          voice,
          contentType: format.contentType,
          extension: format.extension,
        };
      }
    } catch (error) {
      console.warn(
        `OpenRouter TTS request error for ${model}:`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  return null;
}

/**
 * Stores voice audio to R2, falling back to Convex Storage if R2 credentials lack write permission.
 */
export async function storeVoiceAudio(
  ctx: ActionCtx,
  args: {
    audioBuffer: Uint8Array;
    contentType: string;
    extension: string;
    userId: string;
    aiProfileId: string;
  },
): Promise<string> {
  const r2Key = `chatVoices/${args.userId}/${args.aiProfileId}/${Date.now()}.${args.extension}`;
  try {
    await r2.store(ctx, args.audioBuffer, {
      key: r2Key,
      type: args.contentType,
    });
    return r2Key;
  } catch (error) {
    console.warn(
      "R2 voice upload failed, falling back to Convex Storage:",
      error instanceof Error ? error.message : error,
    );
    const arrayBuffer = args.audioBuffer.buffer.slice(
      args.audioBuffer.byteOffset,
      args.audioBuffer.byteOffset + args.audioBuffer.byteLength,
    ) as ArrayBuffer;
    const storageId = await ctx.storage.store(
      new Blob([arrayBuffer], { type: args.contentType }),
    );
    return `convex:${storageId}`;
  }
}
