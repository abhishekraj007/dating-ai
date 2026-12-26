import { View } from "react-native";
import { useQuery } from "convex/react";
import { api } from "@dating-ai/backend";
import type { Id } from "@dating-ai/backend/convex/_generated/dataModel";
import { AIBubbleWrapper } from "./AIBubbleWrapper";
import { MediaPlaceholder, MEDIA_PREVIEW_SIZE } from "./MediaPlaceholder";
import { ZoomableImage } from "@/components/zoomable-image";
import { Text } from "@/components/ui/text";
import { BlurredPremiumImage } from "../blurred-premium-image";
import { useCredits } from "@/hooks/dating/useCredits";
import type { AIBubbleProps, TeaserPhotoData } from "./message-types";

interface TeaserPhotoBubbleProps extends AIBubbleProps {
  data: TeaserPhotoData;
  onUnlock?: () => void;
}

/**
 * Photo the companion "sends" proactively. Blurred for free users and
 * unblurred in place once they upgrade.
 */
export function TeaserPhotoBubble({
  data,
  avatarUrl,
  profileName,
  time,
  onUnlock,
}: TeaserPhotoBubbleProps) {
  const { isPremium, isLoading } = useCredits();
  const imageUrl = useQuery(
    api.features.ai.queries.getTeaserPhotoUrl,
    data.profileId && data.imageKey
      ? {
          profileId: data.profileId as Id<"aiProfiles">,
          imageKey: data.imageKey,
        }
      : "skip",
  );

  return (
    <AIBubbleWrapper
      avatarUrl={avatarUrl}
      profileName={profileName}
      time={time}
    >
      <View
        className="bg-surface rounded-2xl rounded-tl-sm overflow-hidden"
        style={{ width: MEDIA_PREVIEW_SIZE.width }}
      >
        {isLoading || !imageUrl ? (
          <MediaPlaceholder {...MEDIA_PREVIEW_SIZE} showSpinner />
        ) : isPremium ? (
          <ZoomableImage
            source={{ uri: imageUrl }}
            style={MEDIA_PREVIEW_SIZE}
            contentFit="cover"
            transition={200}
            cachePolicy="disk"
          />
        ) : (
          <View style={MEDIA_PREVIEW_SIZE}>
            <BlurredPremiumImage
              imageUrl={imageUrl}
              width={MEDIA_PREVIEW_SIZE.width}
              height={MEDIA_PREVIEW_SIZE.height}
              profileName={profileName}
              profileAvatar={avatarUrl}
              borderRadius={0}
              blurRadius={12}
              onPressUnlock={onUnlock}
            />
          </View>
        )}
        {data.caption ? (
          <View className="px-3.5 py-2.5">
            <Text size="sm" className="text-foreground leading-5">
              {data.caption}
            </Text>
          </View>
        ) : null}
      </View>
    </AIBubbleWrapper>
  );
}
