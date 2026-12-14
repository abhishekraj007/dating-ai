import { useState } from "react";
import { Pressable, View } from "react-native";
import { Button, Spinner, Surface, cn, useThemeColor } from "heroui-native";
import { Check, ChevronRight, Crown, Flame, Target } from "lucide-react-native";
import { Text } from "@/components/ui/text";
import { useCredits } from "@/hooks/dating/useCredits";
import { useDailyMissions } from "@/hooks/dating/useDailyMissions";
import { useAppToast } from "@/hooks/use-app-toast";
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
  const { showToast } = useAppToast();
  const backgroundColor = useThemeColor("background");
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
  const { missions, unclaimedCount } = useDailyMissions();
  const [isClaiming, setIsClaiming] = useState(false);

  if (isLoading) {
    return null;
  }

  const handleClaim = async () => {
    if (isClaiming || hasCheckedInToday) return;
    setIsClaiming(true);
    try {
      await claimDailyCheckIn();
      showToast({
        message: t("streak.claimedToast", { count: nextCheckInReward }),
        tone: "success",
      });
    } catch (error) {
      console.error("Failed to claim daily check-in:", error);
      showToast({
        message: t("missions.claimFailed"),
        tone: "danger",
      });
    } finally {
      setIsClaiming(false);
    }
  };

  const subtitle = !hasCheckedInToday
    ? t("streak.dailyBonusReady", { count: nextCheckInReward })
    : isPremium
      ? t("streak.checkedInPro")
      : t("streak.checkedInFree", {
          remaining: dailyFreeMessagesRemaining,
          limit: dailyFreeMessagesLimit,
        });

  const completedCount = missions.filter((mission) => mission.completed).length;

  return (
    <Surface className="p-0 overflow-hidden">
      <View className="px-3.5 py-3 flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-3 flex-1">
          <View className="w-9 h-9 rounded-xl bg-foreground/[0.06] items-center justify-center shrink-0">
            <Flame size={17} color={foregroundColor} />
          </View>
          <View className="flex-1 gap-0.5">
            <Text size="sm" weight="semibold" numberOfLines={1}>
              {t("streak.title", { count: currentStreak })}
            </Text>
            <Text size="xs" variant="muted" numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
        </View>

        {!hasCheckedInToday ? (
          <Button
            size="sm"
            className="bg-foreground rounded-full px-3.5 shrink-0"
            onPress={() => void handleClaim()}
            isDisabled={isClaiming}
          >
            {isClaiming ? (
              <Spinner size="sm" color={backgroundColor} />
            ) : null}
            <Button.Label className="text-background font-semibold text-xs">
              {t("streak.claimButton", { count: nextCheckInReward })}
            </Button.Label>
          </Button>
        ) : !isPremium && onSubscribe ? (
          <Pressable
            onPress={onSubscribe}
            className="flex-row items-center gap-1 rounded-full bg-foreground/[0.08] px-3 py-1.5 shrink-0 active:opacity-75"
          >
            <Crown size={12} color={foregroundColor} />
            <Text size="xs" weight="semibold">
              {t("streak.goPro")}
            </Text>
          </Pressable>
        ) : (
          <View className="w-7 h-7 rounded-full bg-foreground/[0.06] items-center justify-center shrink-0">
            <Check size={14} color={mutedColor} />
          </View>
        )}
      </View>

      {onOpenMissions ? (
        <>
          <View className="h-px bg-border mx-3.5" />
          <Pressable
            onPress={onOpenMissions}
            className="px-3.5 py-2.5 flex-row items-center justify-between gap-2 active:opacity-70"
          >
            <View className="flex-row items-center gap-2 flex-1">
              <Target size={14} color={mutedColor} />
              <Text size="xs" weight="medium">
                {t("missions.entryTitle")}
              </Text>
              {missions.length > 0 ? (
                <View className="flex-row items-center gap-1 ml-1">
                  {missions.map((mission) => (
                    <View
                      key={mission.id}
                      className={cn(
                        "h-1 w-3 rounded-full",
                        mission.completed
                          ? "bg-foreground"
                          : "bg-foreground/15",
                      )}
                    />
                  ))}
                </View>
              ) : null}
            </View>

            <View className="flex-row items-center gap-1.5 shrink-0">
              {unclaimedCount > 0 ? (
                <View className="rounded-full bg-foreground px-2.5 py-0.5">
                  <Text
                    size="xs"
                    weight="semibold"
                    style={{
                      color: backgroundColor,
                      fontSize: 11,
                      lineHeight: 14,
                    }}
                  >
                    {t("missions.readyToClaim", { count: unclaimedCount })}
                  </Text>
                </View>
              ) : missions.length > 0 ? (
                <Text size="xs" variant="muted">
                  {completedCount}/{missions.length}
                </Text>
              ) : null}
              <ChevronRight size={14} color={mutedColor} />
            </View>
          </Pressable>
        </>
      ) : null}
    </Surface>
  );
}
