import { useState } from "react";
import { View } from "react-native";
import { Button, Card, Chip, Spinner, useThemeColor } from "heroui-native";
import { ChevronRight, Crown, Flame, Gift, Target } from "lucide-react-native";
import { Text } from "@/components/ui/text";
import { useCredits } from "@/hooks/dating/useCredits";
import { useDailyMissions } from "@/hooks/dating/useDailyMissions";
import { useTranslation } from "@/hooks/use-translation";

interface DailyStreakCardProps {
  onSubscribe?: () => void;
  onOpenMissions?: () => void;
}

export function DailyStreakCard({
  onSubscribe,
  onOpenMissions,
}: DailyStreakCardProps) {
  const { t } = useTranslation();
  const accentColor = useThemeColor("accent");
  const accentForeground = useThemeColor("accent-foreground");
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");
  const {
    isLoading,
    isPremium,
    dailyFreeMessagesRemaining,
    dailyFreeMessagesLimit,
    currentStreak,
    hasCheckedInToday,
    nextCheckInReward,
    claimDailyCheckIn,
  } = useCredits();
  const { unclaimedCount } = useDailyMissions();
  const [isClaiming, setIsClaiming] = useState(false);

  if (isLoading) {
    return null;
  }

  const handleClaim = async () => {
    if (isClaiming || hasCheckedInToday) return;
    setIsClaiming(true);
    try {
      await claimDailyCheckIn();
    } catch (error) {
      console.error("Failed to claim daily check-in:", error);
    } finally {
      setIsClaiming(false);
    }
  };

  return (
    <View className="px-4 pt-2 pb-3">
      <Card variant="secondary" className="rounded-2xl border border-border">
        <Card.Body className="gap-3">
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-1 gap-1">
              <View className="flex-row items-center gap-2 flex-wrap">
                <View className="flex-row items-center gap-1.5">
                  <Flame size={15} color={foregroundColor} />
                  <Text className="text-foreground font-semibold text-sm">
                    {t("streak.title", { count: currentStreak })}
                  </Text>
                </View>
                {isPremium ? (
                  <Chip size="sm" variant="secondary">
                    <Crown size={12} color={foregroundColor} />
                    <Chip.Label className="text-foreground">
                      {t("streak.proUnlimited")}
                    </Chip.Label>
                  </Chip>
                ) : (
                  <Chip size="sm" variant="secondary">
                    <Chip.Label className="text-muted">
                      {t("streak.dailyFree", {
                        remaining: dailyFreeMessagesRemaining,
                        limit: dailyFreeMessagesLimit,
                      })}
                    </Chip.Label>
                  </Chip>
                )}
              </View>
              <Text className="text-muted text-xs">
                {hasCheckedInToday
                  ? t("streak.claimedToday")
                  : t("streak.claimHint", { count: nextCheckInReward })}
              </Text>
            </View>

            {hasCheckedInToday ? (
              !isPremium && onSubscribe ? (
                <Button size="sm" variant="secondary" onPress={onSubscribe}>
                  <Crown size={14} color={foregroundColor} />
                  <Button.Label className="text-foreground font-medium">
                    {t("streak.goPro")}
                  </Button.Label>
                </Button>
              ) : (
                <Chip size="sm" variant="secondary">
                  <Chip.Label className="text-muted">
                    {t("streak.claimedBadge")}
                  </Chip.Label>
                </Chip>
              )
            ) : (
              <Button
                size="sm"
                onPress={handleClaim}
                isDisabled={isClaiming}
              >
                {isClaiming ? (
                  <Spinner size="sm" />
                ) : (
                  <Gift size={14} color={accentForeground} />
                )}
                <Button.Label>
                  {t("streak.claimButton", { count: nextCheckInReward })}
                </Button.Label>
              </Button>
            )}
          </View>

          {onOpenMissions ? (
            <Button
              size="sm"
              variant="secondary"
              className="w-full justify-between"
              onPress={onOpenMissions}
            >
              <View className="flex-row items-center gap-2 flex-1">
                <Target size={14} color={mutedColor} />
                <Button.Label className="text-foreground font-medium">
                  {t("missions.entryTitle")}
                </Button.Label>
              </View>
              <View className="flex-row items-center gap-1.5">
                {unclaimedCount > 0 ? (
                  <View className="flex-row items-center gap-1.5 px-2 py-0.5 rounded-full bg-background border border-border">
                    <View
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: accentColor }}
                    />
                    <Text className="text-foreground text-[11px] font-semibold">
                      {t("missions.unclaimedBadge", { count: unclaimedCount })}
                    </Text>
                  </View>
                ) : null}
                <ChevronRight size={14} color={mutedColor} />
              </View>
            </Button>
          ) : null}
        </Card.Body>
      </Card>
    </View>
  );
}
