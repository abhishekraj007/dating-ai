import {
  FAL_FLUX_3_1_MODEL,
  FAL_GPT_IMAGE_2_6_SUNBURST_MODEL,
  FAL_SEEDREAM_5_5_MODEL,
} from "./profileGen/imageModelOptions";

export {
  FAL_FLUX_3_1_MODEL,
  FAL_GPT_IMAGE_2_6_SUNBURST_MODEL,
  FAL_SEEDREAM_5_5_MODEL,
  IMAGE_GENERATION_MODEL_OPTIONS,
  normalizeImageGenerationModel,
} from "./profileGen/imageModelOptions";
export type { ImageGenerationModelOption } from "./profileGen/imageModelOptions";

const DEV_IMAGE_GENERATION_DELAY_MS = 10_000;

type ImageModelAttempt = {
  model: string;
  error: string;
};

export type ImageGenerationResult =
  | {
      success: true;
      imageUrl: string;
      model: string;
    }
  | {
      success: false;
      error: string;
      attempts: ImageModelAttempt[];
    };

// ---------------------------------------------------------------------------
// fal.ai model chain
// ---------------------------------------------------------------------------

const FAL_BASE_URL = "https://fal.run";

type FalImageModel = "gpt-image-2.6-sunburst" | "seedream-5.5" | "flux-3.1";

type FalModelConfig = {
  id: FalImageModel;
  name: string;
  textToImageEndpoint: string;
  editEndpoint: string;
};

const FAL_IMAGE_MODELS: FalModelConfig[] = [
  {
    id: "gpt-image-2.6-sunburst",
    name: FAL_GPT_IMAGE_2_6_SUNBURST_MODEL,
    textToImageEndpoint: `${FAL_BASE_URL}/openai/gpt-image-2.6/sunburst/text-to-image`,
    editEndpoint: `${FAL_BASE_URL}/openai/gpt-image-2.6/sunburst/edit`,
  },
  {
    id: "seedream-5.5",
    name: FAL_SEEDREAM_5_5_MODEL,
    textToImageEndpoint: `${FAL_BASE_URL}/bytedance/seedream/v5.5/text-to-image`,
    editEndpoint: `${FAL_BASE_URL}/bytedance/seedream/v5.5/edit`,
  },
  {
    id: "flux-3.1",
    name: FAL_FLUX_3_1_MODEL,
    textToImageEndpoint: `${FAL_BASE_URL}/blackforestlabs/flux-3.1/text-to-image`,
    editEndpoint: `${FAL_BASE_URL}/blackforestlabs/flux-3.1/edit-image`,
  },
];

/**
 * Map common aspect-ratio strings (e.g. "3:4", "9:16") to the preset
 * `image_size` names accepted by the fal.ai GPT Image and Seedream endpoints.
 * Falls back to "portrait_4_3" when no match is found.
 */
function mapAspectRatioToFalSize(aspectRatio: string): string {
  const presets: Record<string, string> = {
    "1:1": "square",
    "4:3": "landscape_4_3",
    "3:4": "portrait_4_3",
    "16:9": "landscape_16_9",
    "9:16": "portrait_16_9",
  };
  return presets[aspectRatio] ?? "portrait_4_3";
}

function buildFalRequestBody(args: {
  model: FalImageModel;
  prompt: string;
  aspectRatio: string;
  referenceImageUrls: string[];
  enableSafety?: boolean;
}): Record<string, unknown> {
  const hasReference = args.referenceImageUrls.length > 0;
  const referenceInput = hasReference
    ? { image_urls: args.referenceImageUrls }
    : {};

  if (args.model === "gpt-image-2.6-sunburst") {
    return {
      prompt: args.prompt,
      quality: "medium",
      output_format: "webp",
      num_images: 1,
      image_size: mapAspectRatioToFalSize(args.aspectRatio),
      enable_safety_checker: args.enableSafety !== false,
      ...referenceInput,
    };
  }

  if (args.model === "seedream-5.5") {
    return {
      prompt: args.prompt,
      output_format: "jpeg",
      num_images: 1,
      image_size: mapAspectRatioToFalSize(args.aspectRatio),
      enable_safety_checker: args.enableSafety !== false,
      ...referenceInput,
    };
  }

  return {
    prompt: args.prompt,
    output_format: "jpeg",
    aspect_ratio: args.aspectRatio,
    safety_tolerance: args.enableSafety === false ? 4 : 2,
    ...referenceInput,
  };
}

type FalImageResponse = {
  images: Array<{
    url: string;
    width: number;
    height: number;
    content_type?: string;
    file_name?: string;
  }>;
};

async function generateWithFal(args: {
  prompt: string;
  aspectRatio: string;
  referenceImageUrls: string[];
  model: FalModelConfig;
  enableSafety?: boolean;
}): Promise<{ imageUrl: string }> {
  const falKey = process.env.FAL_KEY;
  if (!falKey) throw new Error("FAL_KEY is not configured");

  const endpoint =
    args.referenceImageUrls.length > 0
      ? args.model.editEndpoint
      : args.model.textToImageEndpoint;

  const body = buildFalRequestBody({
    model: args.model.id,
    prompt: args.prompt,
    aspectRatio: args.aspectRatio,
    referenceImageUrls: args.referenceImageUrls,
    enableSafety: args.enableSafety,
  });

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Key ${falKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "unknown");
    throw new Error(`fal.ai responded with ${response.status}: ${errorText}`);
  }

  const data = (await response.json()) as FalImageResponse;
  const url = data.images?.[0]?.url;
  if (!url) {
    throw new Error("fal.ai returned no image URL in response");
  }

  return { imageUrl: url };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

function falModelFromName(modelName: string): FalModelConfig | undefined {
  return FAL_IMAGE_MODELS.find((model) => model.name === modelName);
}

function buildImageGenerationAttempts(
  preferredModel?: string,
): FalModelConfig[] {
  const preferred = preferredModel
    ? falModelFromName(preferredModel)
    : undefined;
  if (!preferred) {
    return FAL_IMAGE_MODELS;
  }
  return [
    preferred,
    ...FAL_IMAGE_MODELS.filter((model) => model.id !== preferred.id),
  ];
}

// NOTE: We intentionally do NOT include "freckles and marks" here.
// Image models treat every mention of a skin feature as an emphasis cue and
// amplify it. Telling the model to preserve freckles caused the showcase
// images to render noticeably heavier freckling than the reference photo.
// "Skin tone" alone is sufficient to keep the ethnicity / complexion stable.
//
// IMPORTANT: this prefix is intentionally identity-only. Previously it also
// said "preserve body type exactly" and "only change outfit, pose, setting" -
// which models treat as an instruction to keep the head crop, head angle,
// silhouette, and even the clothing close to the reference. That made every
// showcase slot mirror the avatar. We now lock only facial identity, explicitly
// state that the reference is not a pose template, and free pose / framing /
// outfit / setting so per-slot prompts can actually drive variation.
const REFERENCE_IMAGE_CONSISTENCY_PREFIX =
  "The person in the reference image is the same person in this image. Treat the reference as an identity reference only, never as a pose or composition template. Preserve only their facial identity: face shape, skin tone, eye color, eyebrow shape, hair color and texture. Do not copy the reference image's gaze direction, eye line, head angle, facial expression, crop, or camera angle. Their pose, body framing, outfit, setting, and lighting must follow the description below.";

export function imageGenerationModelName(
  isDev: boolean,
  preferredModel?: string,
): string {
  if (isDev) return "picsum.photos (dev)";
  return buildImageGenerationAttempts(preferredModel)
    .map((model) => model.name)
    .join(" -> ");
}

export async function generateImageWithFallback(args: {
  prompt: string;
  aspectRatio: string;
  referenceImageUrls?: string[];
  applyReferenceConsistencyPrefix?: boolean;
  preferredModel?: string;
  enableSafety?: boolean;
  isDev: boolean;
  devWidth: number;
  devHeight: number;
}): Promise<ImageGenerationResult> {
  if (args.isDev) {
    try {
      await new Promise((resolve) =>
        setTimeout(resolve, DEV_IMAGE_GENERATION_DELAY_MS),
      );

      const seed = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      return {
        success: true,
        imageUrl: `https://picsum.photos/seed/${encodeURIComponent(seed)}/${args.devWidth}/${args.devHeight}`,
        model: "picsum.photos (dev)",
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
        attempts: [
          {
            model: "picsum.photos (dev)",
            error: error instanceof Error ? error.message : "Unknown error",
          },
        ],
      };
    }
  }

  const referenceImageUrls = args.referenceImageUrls?.filter(Boolean) ?? [];
  const applyReferenceConsistencyPrefix =
    args.applyReferenceConsistencyPrefix ?? true;
  const prompt =
    referenceImageUrls.length > 0 && applyReferenceConsistencyPrefix
      ? `${REFERENCE_IMAGE_CONSISTENCY_PREFIX} ${args.prompt}`
      : args.prompt;

  const attempts: ImageModelAttempt[] = [];
  const generationAttempts = buildImageGenerationAttempts(args.preferredModel);
  const hasFalKey = Boolean(process.env.FAL_KEY);

  for (const generationAttempt of generationAttempts) {
    if (!hasFalKey) {
      attempts.push({
        model: generationAttempt.name,
        error: "FAL_KEY is not configured",
      });
      continue;
    }

    try {
      const result = await generateWithFal({
        prompt,
        aspectRatio: args.aspectRatio,
        referenceImageUrls,
        model: generationAttempt,
        enableSafety: args.enableSafety,
      });
      return {
        success: true,
        imageUrl: result.imageUrl,
        model: generationAttempt.name,
      };
    } catch (error) {
      attempts.push({
        model: generationAttempt.name,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return {
    success: false,
    error: attempts
      .map((attempt) => `${attempt.model}: ${attempt.error}`)
      .join(" | "),
    attempts,
  };
}
