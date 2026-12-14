import { useState } from "react";
import { View } from "react-native";
import { Button } from "heroui-native";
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
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) {
    return null;
  }

  return (
    <View className="items-center px-6 my-3">
      <View className="w-full max-w-[336px] bg-surface border border-border rounded-2xl p-3.5 gap-3">
        <Text size="sm" className="leading-5">
          {data.pitch}
        </Text>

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
