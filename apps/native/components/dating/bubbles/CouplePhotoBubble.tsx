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
import type { CouplePhotoData } from "./message-types";

interface CouplePhotoBubbleProps {
  data: CouplePhotoData;
  companionName?: string;
  isUnlockedInAlbum?: boolean;
  isUnlocking?: boolean;
  onUnlockPhoto?: (photoId: Id<"couplePhotos">) => void;
}

export function CouplePhotoBubble({
  data,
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
    <View className="items-center px-6 my-3">
      <View
        className="w-[256px] rounded-2xl overflow-hidden bg-surface border border-border"
        style={{ aspectRatio: 3 / 4 }}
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
              <Text className="text-white font-semibold text-sm text-center">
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
            containerStyle={{ width: "100%", aspectRatio: 3 / 4 }}
            style={{ width: 256, height: 341, borderRadius: 16 }}
            contentFit="cover"
            allowDownload
          />
        )}
      </View>
    </View>
  );
}
