import { useState } from "react";
import { View } from "react-native";
import { Button, useThemeColor } from "heroui-native";
import { Camera } from "lucide-react-native";
import { Text } from "@/components/ui/text";
import { useTranslation } from "@/hooks/use-translation";
import type { CouplePhotoInviteData } from "./message-types";

interface CouplePhotoInviteBubbleProps {
  data: CouplePhotoInviteData;
  onAcceptInvite?: (sceneId: string) => void;
}

export function CouplePhotoInviteBubble({
  data,
  onAcceptInvite,
}: CouplePhotoInviteBubbleProps) {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) {
    return null;
  }

  return (
    <View className="items-center px-6 my-3">
      <View className="w-full max-w-[336px] bg-surface border border-border rounded-2xl p-4 gap-3">
        <View className="flex-row items-center gap-2.5">
          <View className="w-8 h-8 rounded-full bg-foreground/10 items-center justify-center">
            <Camera size={15} color={foregroundColor} />
          </View>
          <View className="flex-1">
            <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted">
              {t("couplePhoto.inviteEyebrow")}
            </Text>
            <Text className="text-foreground font-semibold text-sm">
              {data.sceneTitle}
            </Text>
          </View>
        </View>

        <Text className="text-muted text-xs leading-5">{data.pitch}</Text>

        <View className="flex-row gap-2">
          <Button
            size="sm"
            variant="secondary"
            className="flex-1"
            onPress={() => setDismissed(true)}
          >
            <Button.Label className="text-foreground font-medium">
              {t("couplePhoto.notNow")}
            </Button.Label>
          </Button>
          <Button
            size="sm"
            className="flex-1 bg-foreground"
            onPress={() => onAcceptInvite?.(data.sceneId)}
          >
            <Button.Label className="text-background font-semibold">
              {t("couplePhoto.snapTogether")}
            </Button.Label>
          </Button>
        </View>
      </View>
    </View>
  );
}
