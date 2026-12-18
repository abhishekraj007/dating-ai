import type { PublicProfileCard } from "@/components/public/character-card";
import { api, fetchCachedQuery } from "@/lib/convex-client";
import type { PublicSegment } from "@/lib/public-segments";
import type { AvatarImageRequest } from "@dating-ai/backend";
import { WEB_CARD_IMAGE_PRESET } from "@/lib/image-presets";

const INITIAL_PUBLIC_PROFILE_LIMIT = 15;
const ADULT_DISCOVERY_TERMS = [
  "adult",
  "dirty talk",
  "erotic",
  "explicit",
  "nsfw",
  "sexting",
];

function genderFromSegment(segment: PublicSegment) {
  if (segment === "guys") {
    return "male" as const;
  }

  if (segment === "girls") {
    return "female" as const;
  }

  return null;
}

export async function getInitialPublicProfiles(
  segment: PublicSegment,
  limit = INITIAL_PUBLIC_PROFILE_LIMIT,
  image?: AvatarImageRequest,
  revalidate = 300,
): Promise<PublicProfileCard[]> {
  const gender = genderFromSegment(segment);

  if (!gender) {
    return [];
  }

  try {
    const profiles = await fetchCachedQuery(
      api.features.ai.queries.getPublicProfiles,
      {
        gender,
        limit: Math.ceil(limit * 1.5),
        imageWidth: image?.imageWidth ?? WEB_CARD_IMAGE_PRESET.imageWidth,
        imageQuality: image?.imageQuality ?? WEB_CARD_IMAGE_PRESET.imageQuality,
      },
      revalidate,
    );

    return profiles.filter(isBroadDiscoverySafeProfile).slice(0, limit);
  } catch (error) {
    console.error("Failed to fetch initial public profiles", error);
    return [];
  }
}

function isBroadDiscoverySafeProfile(profile: PublicProfileCard) {
  const searchableText = [
    profile.tagline,
    profile.occupation,
    ...profile.interests,
  ]
    .join(" ")
    .toLowerCase();

  return !ADULT_DISCOVERY_TERMS.some((term) => searchableText.includes(term));
}
