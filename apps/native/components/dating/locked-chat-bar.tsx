import { View } from "react-native";
import { Button, useThemeColor } from "heroui-native";
import { Crown } from "lucide-react-native";
import { Text } from "@/components/ui/text";
import { useTranslation } from "@/hooks/use-translation";

interface LockedChatBarProps {
  companionName: string;
  hasTeasers: boolean;
  onPressUnlock: () => void;
  bottomInset: number;
}

export function LockedChatBar({
  companionName,
  hasTeasers,
  onPressUnlock,
  bottomInset,
}: LockedChatBarProps) {
  const { t } = useTranslation();
  const accentForeground = useThemeColor("accent-foreground");

  return (
    <View
      className="border-t border-border bg-background px-4 pt-3 gap-2.5"
      style={{ paddingBottom: bottomInset }}
    >
      <View className="flex-row items-center justify-center gap-2">
        <View className="h-2 w-2 rounded-full bg-danger" />
        <Text size="xs" weight="medium" className="text-foreground">
          {hasTeasers
            ? t("lockedChat.teasersWaiting", { name: companionName })
            : t("lockedChat.unlockSubtitle", { name: companionName })}
        </Text>
      </View>

      <Button size="lg" className="w-full" onPress={onPressUnlock}>
        <Crown size={18} color={accentForeground} />
        <Button.Label>
          {t("lockedChat.cta", { name: companionName })}
        </Button.Label>
      </Button>
    </View>
  );
}
