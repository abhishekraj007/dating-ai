"use client";

import type { NsfwPlatform } from "@dating-ai/backend/convex/features/appConfig/shared";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

const PLATFORMS: ReadonlyArray<{
  platform: NsfwPlatform;
  label: string;
  semiDescription: string;
  nsfwDescription: string;
}> = [
  {
    platform: "ios",
    label: "iOS",
    semiDescription:
      "Allow NSFW text chat on iOS while keeping generated photos and videos App Store-safe.",
    nsfwDescription: "Allow NSFW content on iOS devices.",
  },
  {
    platform: "android",
    label: "Android",
    semiDescription:
      "Allow NSFW text chat on Android while keeping generated photos and videos Play Store-safe.",
    nsfwDescription: "Allow NSFW content on Android devices.",
  },
  {
    platform: "web",
    label: "Web",
    semiDescription:
      "Allow NSFW text chat on web while keeping generated photos and videos safe.",
    nsfwDescription: "Allow NSFW content on web browsers.",
  },
];

interface ContentModerationCardsProps {
  nsfwEnabledPlatforms: Array<NsfwPlatform>;
  semiNsfwEnabledPlatforms: Array<NsfwPlatform>;
  isSaving: boolean;
  onToggleNsfwPlatform: (platform: NsfwPlatform, checked: boolean) => void;
  onToggleSemiNsfwPlatform: (platform: NsfwPlatform, checked: boolean) => void;
}

export function ContentModerationCards({
  nsfwEnabledPlatforms,
  semiNsfwEnabledPlatforms,
  isSaving,
  onToggleNsfwPlatform,
  onToggleSemiNsfwPlatform,
}: ContentModerationCardsProps) {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Semi-NSFW Config</CardTitle>
          <CardDescription>
            Allow NSFW text conversations while rewriting NSFW photo and video
            requests into App Store-safe glamour or mildly suggestive media with
            safety filters enabled. Takes precedence over NSFW Config on the
            same platform.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {PLATFORMS.map(({ platform, label, semiDescription }) => {
            const id = `semi-nsfw-${platform}`;
            return (
              <div
                key={id}
                className="flex items-center justify-between gap-4"
              >
                <div className="space-y-0.5">
                  <Label htmlFor={id}>{label}</Label>
                  <p className="text-xs text-muted-foreground">
                    {semiDescription}
                  </p>
                </div>
                <Switch
                  id={id}
                  checked={semiNsfwEnabledPlatforms.includes(platform)}
                  disabled={isSaving}
                  onCheckedChange={(checked) =>
                    onToggleSemiNsfwPlatform(platform, checked)
                  }
                />
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>NSFW Config</CardTitle>
          <CardDescription>
            Control which platforms are allowed to send and receive full NSFW
            content. Disabled platforms receive SFW-only agent responses unless
            Semi-NSFW is enabled.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {PLATFORMS.map(({ platform, label, nsfwDescription }) => {
            const id = `nsfw-${platform}`;
            const isChecked = nsfwEnabledPlatforms.includes(platform);
            const isOverridden =
              isChecked && semiNsfwEnabledPlatforms.includes(platform);
            return (
              <div
                key={id}
                className="flex items-center justify-between gap-4"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Label htmlFor={id}>{label}</Label>
                    {isOverridden ? (
                      <Badge variant="secondary">Overridden by Semi-NSFW</Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {nsfwDescription}
                  </p>
                </div>
                <Switch
                  id={id}
                  checked={isChecked}
                  disabled={isSaving}
                  onCheckedChange={(checked) =>
                    onToggleNsfwPlatform(platform, checked)
                  }
                />
              </div>
            );
          })}
        </CardContent>
      </Card>
    </>
  );
}
