"use node";

import type { ActionCtx } from "../../_generated/server";
import { r2 } from "../../uploads";

const OPENROUTER_IMAGES_URL = "https://openrouter.ai/api/v1/images";
const DEFAULT_COUPLE_MODEL = "openai/gpt-image-2.6-sunburst";
const FALLBACK_COUPLE_MODELS = [
  "bytedance-seed/seedream-5-5",
  "black-forest-labs/flux-3-1-image",
] as const;

function extensionFromMediaType(mediaType: string | undefined): string {
  if (!mediaType) return "jpg";
  if (mediaType.includes("png")) return "png";
  if (mediaType.includes("webp")) return "webp";
  return "jpg";
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const cleaned = b64.includes(",") ? (b64.split(",")[1] ?? b64) : b64;
  return new Uint8Array(Buffer.from(cleaned, "base64"));
}

async function callOpenRouterImageEdit(args: {
  apiKey: string;
  model: string;
  prompt: string;
  referenceImageUrls: string[];
  aspectRatio: string;
}): Promise<{
  imageBuffer: Uint8Array;
  contentType: string;
  extension: string;
  model: string;
} | null> {
  const body: Record<string, unknown> = {
    model: args.model,
    prompt: args.prompt,
    aspect_ratio: args.aspectRatio,
    response_format: "b64_json",
    input_references: args.referenceImageUrls.map((url) => ({
      type: "image_url",
      image_url: { url },
    })),
  };

  if (args.model.startsWith("openai/")) {
    body.quality = "medium";
    body.output_format = "jpeg";
  }

  const response = await fetch(OPENROUTER_IMAGES_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${args.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "unknown");
    console.warn(
      `OpenRouter image generation failed for ${args.model} (${response.status}): ${errorText.slice(0, 300)}`,
    );
    return null;
  }

  const payload = (await response.json()) as {
    data?: Array<{
      b64_json?: string;
      url?: string;
      media_type?: string;
    }>;
  };

  const first = payload?.data?.[0];
  if (!first) {
    console.warn(`OpenRouter image returned empty data for ${args.model}`);
    return null;
  }

  if (first.b64_json) {
    const contentType = first.media_type || "image/jpeg";
    const imageBuffer = decodeBase64ToBytes(first.b64_json);
    if (imageBuffer.byteLength < 1024) {
      return null;
    }
    return {
      imageBuffer,
      contentType,
      extension: extensionFromMediaType(contentType),
      model: args.model,
    };
  }

  if (first.url) {
    const imgRes = await fetch(first.url);
    if (!imgRes.ok) {
      return null;
    }
    const contentType =
      imgRes.headers.get("content-type") || first.media_type || "image/jpeg";
    const imageBuffer = new Uint8Array(await imgRes.arrayBuffer());
    if (imageBuffer.byteLength < 1024) {
      return null;
    }
    return {
      imageBuffer,
      contentType,
      extension: extensionFromMediaType(contentType),
      model: args.model,
    };
  }

  return null;
}

export async function generateOpenRouterCoupleImage(args: {
  prompt: string;
  referenceImageUrls: string[];
  aspectRatio?: string;
}): Promise<{
  imageBuffer: Uint8Array;
  contentType: string;
  extension: string;
  model: string;
} | null> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    console.warn("OpenRouter image skipped: OPENROUTER_API_KEY is missing.");
    return null;
  }

  const primary =
    process.env.AI_COUPLE_IMAGE_MODEL?.trim() || DEFAULT_COUPLE_MODEL;
  const models = Array.from(new Set([primary, ...FALLBACK_COUPLE_MODELS]));

  for (const model of models) {
    try {
      const result = await callOpenRouterImageEdit({
        apiKey,
        model,
        prompt: args.prompt,
        referenceImageUrls: args.referenceImageUrls,
        aspectRatio: args.aspectRatio ?? "3:4",
      });
      if (result) {
        return result;
      }
    } catch (error) {
      console.warn(
        `OpenRouter image error for ${model}:`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  return null;
}

/**
 * Stores a generated couple photo to R2, falling back to Convex Storage if R2 lacks write permissions.
 */
export async function storeCouplePhotoAsset(
  ctx: ActionCtx,
  args: {
    imageBuffer: Uint8Array;
    contentType: string;
    extension: string;
    userId: string;
    aiProfileId: string;
  },
): Promise<string> {
  const r2Key = `couplePhotos/${args.userId}/${args.aiProfileId}/${Date.now()}.${args.extension}`;
  try {
    await r2.store(ctx, args.imageBuffer, {
      key: r2Key,
      type: args.contentType,
    });
    return r2Key;
  } catch (error) {
    console.warn(
      "R2 couple photo upload failed, falling back to Convex Storage:",
      error instanceof Error ? error.message : error,
    );
    const arrayBuffer = args.imageBuffer.buffer.slice(
      args.imageBuffer.byteOffset,
      args.imageBuffer.byteOffset + args.imageBuffer.byteLength,
    ) as ArrayBuffer;
    const storageId = await ctx.storage.store(
      new Blob([arrayBuffer], { type: args.contentType }),
    );
    return `convex:${storageId}`;
  }
}
