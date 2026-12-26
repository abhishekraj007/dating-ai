import { View } from "react-native";
import { Image } from "expo-image";
import { Avatar, Button, Spinner, useThemeColor } from "heroui-native";
import {
  Coins,
  Crown,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  Mic,
} from "lucide-react-native";
import { CustomBottomSheet } from "@/components/bottom-sheet";
import { CachedAvatarImage } from "@/components/cached-avatar-image";
import { Text } from "@/components/ui/text";
import { useTranslation } from "@/hooks/use-translation";

export type ChatPaywallReason =
  | "locked_chat"
  | "messages"
  | "media"
  | "voice"
  | "thought";

interface ChatPaywallSheetProps {
  isOpen: boolean;
  onClose: () => void;
  reason: ChatPaywallReason;
  companionName: string;
  companionAvatarUrl?: string | null;
  teaserImageUrl?: string | null;
  showCreditsOption?: boolean;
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
  teaserImageUrl,
  showCreditsOption = false,
  isUnlocking,
  onSubscribe,
  onBuyCredits,
}: ChatPaywallSheetProps) {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");
  const accentForeground = useThemeColor("accent-foreground");
  const previewUri = teaserImageUrl ?? companionAvatarUrl;

  return (
    <CustomBottomSheet isOpen={isOpen} onClose={onClose}>
      <View className="px-6 pt-4 pb-8 items-center gap-4">
        <View className="items-center gap-2.5">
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
          <Text variant="muted" size="sm" className="text-center leading-5">
            {t(`chatPaywall.${reason}Body`, { name: companionName })}
          </Text>
        </View>

        <View className="w-full rounded-2xl border border-border bg-surface p-3 flex-row items-center gap-3.5">
          <View className="w-14 h-17 rounded-xl overflow-hidden bg-background items-center justify-center shrink-0">
            {previewUri ? (
              <Image
                source={{ uri: previewUri }}
                style={{ width: "100%", height: "100%" }}
                contentFit="cover"
                blurRadius={teaserImageUrl ? 10 : 24}
                cachePolicy="memory-disk"
              />
            ) : null}
            <View className="absolute inset-0 bg-black/25 items-center justify-center">
              <View className="h-7 w-7 rounded-full bg-black/55 items-center justify-center">
                <Lock size={13} color="#fff" />
              </View>
            </View>
          </View>

          <View className="flex-1 gap-2">
            <View className="flex-row items-center gap-2">
              <ImageIcon size={14} color={mutedColor} />
              <Text size="xs" weight="medium" className="flex-1">
                {t("chatPaywall.waitingPhoto")}
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <Mic size={14} color={mutedColor} />
              <Text size="xs" weight="medium" className="flex-1">
                {t("chatPaywall.waitingVoice")}
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <MessageCircle size={14} color={mutedColor} />
              <Text size="xs" weight="medium" className="flex-1">
                {t("chatPaywall.waitingChat")}
              </Text>
            </View>
          </View>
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
          {showCreditsOption ? (
            <Button size="sm" variant="ghost" onPress={onBuyCredits}>
              <Coins size={15} color={foregroundColor} />
              <Button.Label className="text-foreground">
                {t("chatPaywall.secondaryCta")}
              </Button.Label>
            </Button>
          ) : null}
        </View>
      </View>
    </CustomBottomSheet>
  );
}
