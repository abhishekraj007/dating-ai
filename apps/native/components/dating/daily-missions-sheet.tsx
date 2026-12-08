import { View } from "react-native";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import {
  BottomSheet,
  Button,
  Card,
  Chip,
  Spinner,
  useThemeColor,
} from "heroui-native";
import { Check, Crown, Gift } from "lucide-react-native";
import { CustomBottomSheet } from "@/components/bottom-sheet";
import { Text } from "@/components/ui/text";
import { useDailyMissions } from "@/hooks/dating/useDailyMissions";
import { useAppToast } from "@/hooks/use-app-toast";
import { useTranslation } from "@/hooks/use-translation";

interface DailyMissionsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSubscribe: () => void;
}

export function DailyMissionsSheet({
  isOpen,
  onClose,
  onSubscribe,
}: DailyMissionsSheetProps) {
  const { t } = useTranslation();
  const { showToast } = useAppToast();
  const backgroundColor = useThemeColor("background");
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");
  const {
    isLoading,
    isPremium,
    missions,
    allCompleted,
    bonusClaimed,
    bonusCredits,
    claimingId,
    claimMission,
  } = useDailyMissions();

  const handleClaim = async (missionId: string, rewardCredits: number) => {
    try {
      await claimMission(missionId);
      showToast({
        message: t("missions.claimedToast", { count: rewardCredits }),
        tone: "success",
      });
    } catch (error) {
      console.error("Failed to claim mission:", error);
      showToast({
        message: t("missions.claimFailed"),
        tone: "danger",
      });
    }
  };

  return (
    <CustomBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      snapPoints={["76%", "88%"]}
      scrollBehavior="scrollable"
    >
      <View className="px-5 pt-4 pb-2.5 flex-row items-center justify-between gap-2">
        <BottomSheet.Title>{t("missions.sheetTitle")}</BottomSheet.Title>
      </View>

      <BottomSheetScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 32,
          gap: 12,
        }}
        showsVerticalScrollIndicator={false}
      >
        {isLoading ? (
          <View className="py-8 items-center">
            <Spinner size="lg" />
          </View>
        ) : (
          <>
            {missions.map((mission) => {
              const pct = Math.min(
                100,
                Math.round(
                  (mission.progress / Math.max(1, mission.target)) * 100,
                ),
              );
              const isClaimingThis = claimingId === mission.id;

              return (
                <Card
                  key={mission.id}
                  variant="secondary"
                  className="rounded-2xl border border-border"
                >
                  <Card.Body className="gap-2.5">
                    <View className="flex-row items-center justify-between gap-3">
                      <View className="flex-1 gap-0.5">
                        <Text className="text-foreground font-semibold text-sm">
                          {mission.title}
                        </Text>
                        <Text className="text-muted text-xs">
                          {mission.description}
                        </Text>
                      </View>
                      {mission.claimed ? (
                        <Chip size="sm" variant="secondary">
                          <Check size={12} color={mutedColor} />
                          <Chip.Label className="text-muted">
                            {t("missions.claimed")}
                          </Chip.Label>
                        </Chip>
                      ) : mission.completed ? (
                        <Button
                          size="sm"
                          className="bg-foreground"
                          isDisabled={Boolean(claimingId)}
                          onPress={() =>
                            void handleClaim(mission.id, mission.rewardCredits)
                          }
                        >
                          {isClaimingThis ? (
                            <Spinner size="sm" color={backgroundColor} />
                          ) : (
                            <Gift size={14} color={backgroundColor} />
                          )}
                          <Button.Label className="text-background font-semibold">
                            {t("streak.claimButton", {
                              count: mission.rewardCredits,
                            })}
                          </Button.Label>
                        </Button>
                      ) : (
                        <Chip size="sm" variant="secondary">
                          <Chip.Label className="text-muted">
                            +{mission.rewardCredits} cr
                          </Chip.Label>
                        </Chip>
                      )}
                    </View>

                    <View className="gap-1">
                      <View className="h-1.5 w-full rounded-full bg-foreground/15 overflow-hidden">
                        <View
                          className="h-full rounded-full bg-foreground"
                          style={{ width: `${pct}%` }}
                        />
                      </View>
                      <Text className="text-muted text-[11px]">
                        {mission.progress} / {mission.target}
                      </Text>
                    </View>
                  </Card.Body>
                </Card>
              );
            })}

            <Card
              variant="secondary"
              className="rounded-2xl border border-border"
            >
              <Card.Body className="flex-row items-center justify-between gap-3">
                <View className="flex-1 gap-0.5">
                  <Text className="text-foreground font-semibold text-sm">
                    {t("missions.bonusTitle")}
                  </Text>
                  <Text className="text-muted text-xs">
                    {isPremium
                      ? t("missions.bonusProHint", { count: bonusCredits })
                      : t("missions.bonusFreeHint", { count: bonusCredits })}
                  </Text>
                </View>

                {bonusClaimed ? (
                  <Chip size="sm" variant="secondary">
                    <Check size={12} color={mutedColor} />
                    <Chip.Label className="text-muted">
                      {t("missions.claimed")}
                    </Chip.Label>
                  </Chip>
                ) : allCompleted ? (
                  <Button
                    size="sm"
                    className="bg-foreground"
                    isDisabled={Boolean(claimingId)}
                    onPress={() =>
                      void handleClaim("all_complete", bonusCredits)
                    }
                  >
                    {claimingId === "all_complete" ? (
                      <Spinner size="sm" color={backgroundColor} />
                    ) : (
                      <Gift size={14} color={backgroundColor} />
                    )}
                    <Button.Label className="text-background font-semibold">
                      {t("streak.claimButton", { count: bonusCredits })}
                    </Button.Label>
                  </Button>
                ) : !isPremium ? (
                  <Button size="sm" variant="secondary" onPress={onSubscribe}>
                    <Crown size={14} color={foregroundColor} />
                    <Button.Label className="text-foreground font-medium">
                      {t("missions.doubleWithPro")}
                    </Button.Label>
                  </Button>
                ) : (
                  <Chip size="sm" variant="secondary">
                    <Chip.Label className="text-foreground">
                      +{bonusCredits} cr
                    </Chip.Label>
                  </Chip>
                )}
              </Card.Body>
            </Card>
          </>
        )}
      </BottomSheetScrollView>
    </CustomBottomSheet>
  );
}
