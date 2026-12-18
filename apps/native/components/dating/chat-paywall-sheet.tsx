import { View } from "react-native";
import { Avatar, Button, Spinner, useThemeColor } from "heroui-native";
import { Coins, Crown } from "lucide-react-native";
import { CustomBottomSheet } from "@/components/bottom-sheet";
import { CachedAvatarImage } from "@/components/cached-avatar-image";
import { Text } from "@/components/ui/text";
import { useTranslation } from "@/hooks/use-translation";

export type ChatPaywallReason = "messages" | "media" | "thought";

interface ChatPaywallSheetProps {
  isOpen: boolean;
  onClose: () => void;
  reason: ChatPaywallReason;
  companionName: string;
  companionAvatarUrl?: string | null;
  isUnlocking: boolean;
  onSubscribe: () => void;
  onBuyCredits: () => void;
}

export function ChatPaywallSheet({
  isOpen,
  onClose,
  reason,
  companionName,
  companionAvatarUrl,
  isUnlocking,
  onSubscribe,
  onBuyCredits,
}: ChatPaywallSheetProps) {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("foreground");
  const accentForeground = useThemeColor("accent-foreground");

  return (
    <CustomBottomSheet isOpen={isOpen} onClose={onClose}>
      <View className="px-6 pt-4 pb-8 items-center gap-5">
        <View className="items-center gap-3">
          <Avatar size="lg" alt={companionName}>
            {companionAvatarUrl ? (
              <CachedAvatarImage uri={companionAvatarUrl} />
            ) : (
              <Avatar.Fallback>{companionName[0] ?? "A"}</Avatar.Fallback>
            )}
          </Avatar>
          <Text size="xl" weight="bold" className="text-center">
            {t(`chatPaywall.${reason}Title`, { name: companionName })}
          </Text>
          <Text variant="muted" className="text-center leading-6">
            {t(`chatPaywall.${reason}Body`, { name: companionName })}
          </Text>
        </View>

        <View className="w-full gap-1">
          <Button size="lg" isDisabled={isUnlocking} onPress={onSubscribe}>
            {isUnlocking ? (
              <Spinner size="sm" color={accentForeground} />
            ) : (
              <Crown size={18} color={accentForeground} />
            )}
            <Button.Label>{t("chatPaywall.primaryCta")}</Button.Label>
          </Button>
          <Button size="sm" variant="ghost" onPress={onBuyCredits}>
            <Coins size={15} color={foregroundColor} />
            <Button.Label className="text-foreground">
              {t("chatPaywall.secondaryCta")}
            </Button.Label>
          </Button>
        </View>
      </View>
    </CustomBottomSheet>
  );
}
