export const FAL_GPT_IMAGE_2_6_SUNBURST_MODEL =
  "openai/gpt-image-2.6/sunburst (fal.ai)";
export const FAL_SEEDREAM_5_5_MODEL = "bytedance/seedream/v5.5 (fal.ai)";
export const FAL_FLUX_3_1_MODEL = "blackforestlabs/flux-3.1 (fal.ai)";

export type ImageGenerationModelOption = {
  value: string;
  label: string;
  requiresReference: boolean;
};

export const IMAGE_GENERATION_MODEL_OPTIONS: ImageGenerationModelOption[] = [
  {
    value: FAL_GPT_IMAGE_2_6_SUNBURST_MODEL,
    label: "GPT Image 2.6 Sunburst (fal.ai)",
    requiresReference: false,
  },
  {
    value: FAL_SEEDREAM_5_5_MODEL,
    label: "Seedream 5.5 (fal.ai)",
    requiresReference: false,
  },
  {
    value: FAL_FLUX_3_1_MODEL,
    label: "FLUX 3.1 (fal.ai)",
    requiresReference: false,
  },
];

const IMAGE_GENERATION_MODEL_VALUES = new Set(
  IMAGE_GENERATION_MODEL_OPTIONS.map((option) => option.value),
);

export function normalizeImageGenerationModel(
  modelName: string | undefined,
): string | undefined {
  const trimmed = modelName?.trim();
  if (!trimmed) {
    return undefined;
  }
  if (!IMAGE_GENERATION_MODEL_VALUES.has(trimmed)) {
    throw new Error(`Unknown image generation model: ${trimmed}`);
  }
  return trimmed;
}
