import { StyleSheet, View } from "react-native";
import { Avatar, Button, Dialog, Spinner, useThemeColor } from "heroui-native";
import { Check, Crown } from "lucide-react-native";
import { CachedAvatarImage } from "@/components/cached-avatar-image";
import { Text } from "@/components/ui/text";
import { useTranslation } from "@/hooks/use-translation";

interface OnboardingPaywallSheetProps {
  isOpen: boolean;
  onClose: () => void;
  companionName: string;
  companionAvatarUrl?: string | null;
  isUnlocking: boolean;
  onUnlockPro: () => void;
  freeMessageCount: number;
}

const PERK_KEYS = [
  "onboardingPaywall.perkChat",
  "onboardingPaywall.perkMedia",
  "onboardingPaywall.perkVoice",
  "onboardingPaywall.perkCredits",
] as const;

export function OnboardingPaywallSheet({
  isOpen,
  onClose,
  companionName,
  companionAvatarUrl,
  isUnlocking,
  onUnlockPro,
  freeMessageCount,
}: OnboardingPaywallSheetProps) {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("foreground");
  const accentForeground = useThemeColor("accent-foreground");

  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal style={[StyleSheet.absoluteFill, styles.portal]}>
        <Dialog.Overlay className="bg-black/70" />
        <Dialog.Content className="w-[92%] max-w-[380px] self-center rounded-3xl p-6 gap-5">
          <View className="items-center gap-3">
            <View>
              <Avatar size="lg" alt={companionName}>
                {companionAvatarUrl ? (
                  <CachedAvatarImage uri={companionAvatarUrl} />
                ) : (
                  <Avatar.Fallback>{companionName[0] ?? "A"}</Avatar.Fallback>
                )}
              </Avatar>
              <View className="absolute -right-1 -bottom-1 h-6 w-6 rounded-full bg-foreground items-center justify-center">
                <Crown size={13} color="#000" />
              </View>
            </View>
            <Dialog.Title className="text-[22px] font-bold text-foreground text-center">
              {t("onboardingPaywall.title", { name: companionName })}
            </Dialog.Title>
            <Dialog.Description className="text-[15px] leading-[22px] text-muted text-center">
              {t("onboardingPaywall.subtitle", { name: companionName })}
            </Dialog.Description>
          </View>

          <View className="rounded-2xl border border-border bg-surface px-4 py-3 gap-2.5">
            {PERK_KEYS.map((key) => (
              <View key={key} className="flex-row items-center gap-2.5">
                <Check size={16} color={foregroundColor} strokeWidth={3} />
                <Text size="sm" className="flex-1 text-foreground">
                  {t(key)}
                </Text>
              </View>
            ))}
          </View>

          <View className="gap-1">
            <Button size="lg" isDisabled={isUnlocking} onPress={onUnlockPro}>
              {isUnlocking ? (
                <Spinner size="sm" color={accentForeground} />
              ) : (
                <Crown size={18} color={accentForeground} />
              )}
              <Button.Label>{t("onboardingPaywall.primaryCta")}</Button.Label>
            </Button>
            <Button size="sm" variant="ghost" onPress={onClose}>
              <Button.Label className="text-muted">
                {t("onboardingPaywall.dismissCta", { count: freeMessageCount })}
              </Button.Label>
            </Button>
          </View>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  portal: {
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
});
