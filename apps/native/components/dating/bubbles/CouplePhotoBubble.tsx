import { useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { Button, Spinner, useThemeColor } from "heroui-native";
import { Lock } from "lucide-react-native";
import { useQuery } from "convex/react";
import { api } from "@dating-ai/backend";
import type { Id } from "@dating-ai/backend/convex/_generated/dataModel";
import { Text } from "@/components/ui/text";
import { ZoomableImage } from "@/components/zoomable-image";
import { useTranslation } from "@/hooks/use-translation";
import { AIBubbleWrapper } from "./AIBubbleWrapper";
import { MediaPlaceholder } from "./MediaPlaceholder";
import type { AIBubbleProps, CouplePhotoData } from "./message-types";

const COUPLE_PHOTO_SIZE = { width: 240, height: 320 };

interface CouplePhotoBubbleProps extends AIBubbleProps {
  data: CouplePhotoData;
  companionName?: string;
  isUnlockedInAlbum?: boolean;
  isUnlocking?: boolean;
  onUnlockPhoto?: (photoId: Id<"couplePhotos">) => void;
}

export function CouplePhotoProcessingBubble({
  avatarUrl,
  profileName,
  time,
}: AIBubbleProps) {
  const { t } = useTranslation();

  return (
    <AIBubbleWrapper
      avatarUrl={avatarUrl}
      profileName={profileName}
      time={time}
      maxWidth="max-w-[78%]"
    >
      <View
        className="bg-surface rounded-2xl rounded-tl-sm overflow-hidden border border-border"
        style={COUPLE_PHOTO_SIZE}
      >
        <MediaPlaceholder
          {...COUPLE_PHOTO_SIZE}
          showSpinner
          label={t("couplePhoto.generatingBubbleLabel")}
        />
      </View>
    </AIBubbleWrapper>
  );
}

export function CouplePhotoBubble({
  data,
  avatarUrl,
  profileName,
  time,
  isUnlockedInAlbum,
  isUnlocking = false,
  onUnlockPhoto,
}: CouplePhotoBubbleProps) {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("foreground");
  const [locallyUnlocked, setLocallyUnlocked] = useState(false);

  const imageUrl = useQuery(
    api.features.ai.r2Helpers.getCouplePhotoUrl,
    data.imageKey ? { imageKey: data.imageKey } : "skip",
  );

  const isLocked =
    Boolean(data.isLocked) && !isUnlockedInAlbum && !locallyUnlocked;

  return (
    <AIBubbleWrapper
      avatarUrl={avatarUrl}
      profileName={profileName}
      time={time}
      maxWidth="max-w-[78%]"
    >
      <View
        className="bg-surface rounded-2xl rounded-tl-sm overflow-hidden border border-border"
        style={COUPLE_PHOTO_SIZE}
      >
        {!imageUrl ? (
          <View className="flex-1 items-center justify-center">
            <Spinner size="md" color={foregroundColor} />
          </View>
        ) : isLocked ? (
          <View className="w-full h-full relative items-center justify-center">
            <Image
              source={{ uri: imageUrl }}
              style={{ width: "100%", height: "100%" }}
              contentFit="cover"
              blurRadius={48}
              cachePolicy="memory-disk"
            />
            <View className="absolute inset-0 bg-black/45 items-center justify-center px-5 gap-3">
              <View className="w-11 h-11 rounded-full bg-white/15 items-center justify-center">
                <Lock size={20} color="#ffffff" />
              </View>
              <Text
                size="sm"
                weight="semibold"
                style={{ color: "#ffffff" }}
                className="text-center"
              >
                {t("couplePhoto.surpriseLocked")}
              </Text>
              {onUnlockPhoto ? (
                <Button
                  size="sm"
                  className="bg-white"
                  isDisabled={isUnlocking}
                  onPress={() => {
                    onUnlockPhoto(data.photoId as Id<"couplePhotos">);
                    setLocallyUnlocked(true);
                  }}
                >
                  {isUnlocking ? <Spinner size="sm" color="#000000" /> : null}
                  <Button.Label className="text-black font-semibold">
                    {t("couplePhoto.revealCta", {
                      count: data.unlockCost,
                    })}
                  </Button.Label>
                </Button>
              ) : null}
            </View>
          </View>
        ) : (
          <ZoomableImage
            source={{ uri: imageUrl }}
            containerStyle={COUPLE_PHOTO_SIZE}
            style={COUPLE_PHOTO_SIZE}
            contentFit="cover"
            allowDownload
          />
        )}
      </View>
    </AIBubbleWrapper>
  );
}
