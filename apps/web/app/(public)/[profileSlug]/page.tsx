import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { AvatarImageRequest } from "@dating-ai/backend";
import { JsonLd } from "@/components/public/json-ld";
import {
  PublicProfilePage,
  buildPublicProfileFaqs,
} from "@/components/public/public-profile-page";
import { api, fetchCachedQuery } from "@/lib/convex-client";
import {
  isReservedPublicUsername,
  normalizePublicUsername,
} from "@/lib/public-profile-routes";
import { getInitialPublicProfiles } from "@/lib/public-profiles.server";
import {
  buildPublicPageMetadata,
  noIndexRobots,
} from "@/lib/public-metadata";
import { buildPublicProfileStructuredData } from "@/lib/public-structured-data";
import { WEB_PROFILE_HERO_IMAGE_PRESET } from "@/lib/image-presets";
import { getSiteUrl } from "@/lib/site";

export const revalidate = 300;

type ProfileRouteProps = {
  params: Promise<{ profileSlug: string }>;
};

const getPublicProfile = cache(async function getPublicProfile(
  profileSlug: string,
  image: AvatarImageRequest = WEB_PROFILE_HERO_IMAGE_PRESET,
) {
  const normalizedUsername = normalizePublicUsername(profileSlug);
  if (isReservedPublicUsername(normalizedUsername)) {
    return null;
  }

  const profile = await fetchCachedQuery(
    api.features.ai.queries.getPublicProfileByUsername,
    {
      username: normalizedUsername,
      imageWidth: image.imageWidth,
      imageQuality: image.imageQuality,
    },
    300,
  );

  if (!profile || profile.username !== normalizedUsername) {
    return null;
  }

  return profile;
});

function getProfileSegment(gender: "female" | "male") {
  return gender === "male" ? "guys" : "girls";
}

export async function generateMetadata({
  params,
}: ProfileRouteProps): Promise<Metadata> {
  const { profileSlug } = await params;
  const profile = await getPublicProfile(profileSlug);

  if (!profile) {
    return {
      title: "Profile Not Found",
      robots: noIndexRobots,
    };
  }

  const role = profile.gender === "male" ? "AI Boyfriend" : "AI Girlfriend";
  const ageString = profile.age ? `, ${profile.age}` : "";
  const title = `${profile.name}${ageString} – ${role} Chat`;
  const description = profile.bio
    ? `${profile.bio.slice(0, 150).trimEnd()} Chat with ${profile.name} on FeelAI.`
    : `Meet ${profile.name}, a virtual ${role.toLowerCase()} on FeelAI for dating-style chat, roleplay, and companionship.`;

  return buildPublicPageMetadata({
    title,
    description,
    path: `/${profile.username}`,
  });
}

export default async function PublicProfileRoute({ params }: ProfileRouteProps) {
  const { profileSlug } = await params;
  const profile = await getPublicProfile(profileSlug);

  if (!profile) {
    notFound();
  }

  const segment = getProfileSegment(profile.gender);
  const siteUrl = getSiteUrl();
  const pageUrl = `${siteUrl}/${profile.username}`;
  const allRelated = await getInitialPublicProfiles(segment, 6);
  const relatedProfiles = allRelated
    .filter((relatedProfile) => relatedProfile.username !== profile.username)
    .slice(0, 4);
  const profileFaqs = buildPublicProfileFaqs(profile, segment);

  return (
    <>
      <JsonLd
        data={buildPublicProfileStructuredData(
          siteUrl,
          segment,
          pageUrl,
          {
            name: profile.name,
            age: profile.age,
            bio: profile.bio,
            interests: profile.interests,
            occupation: profile.occupation,
            image: profile.avatarUrl,
          },
          profileFaqs.map((faq) => ({
            name: faq.question,
            text: faq.answer,
          })),
        )}
      />
      <PublicProfilePage
        profile={profile}
        relatedProfiles={relatedProfiles}
        segment={segment}
      />
    </>
  );
}
