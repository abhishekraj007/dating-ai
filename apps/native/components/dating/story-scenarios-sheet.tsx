import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BottomSheetFooter,
  BottomSheetScrollView,
  type BottomSheetFooterProps,
} from "@gorhom/bottom-sheet";
import { BottomSheet, Button, Spinner, useThemeColor } from "heroui-native";
import { Check, Lock, X } from "lucide-react-native";
import { CustomBottomSheet } from "@/components/bottom-sheet";
import { Text } from "@/components/ui/text";
import { useTranslation } from "@/hooks/use-translation";
import { STORY_SCENARIO_IMAGES } from "./story-scenario-images";

export type StoryScenarioItem = {
  id: string;
  title: string;
  vibe: string;
  summary: string;
  setting: string;
  isPremium: boolean;
  imageUrl?: string | null;
  imageCacheKey?: string | null;
};

interface StoryScenariosSheetProps {
  isOpen: boolean;
  onClose: () => void;
  scenarios: ReadonlyArray<StoryScenarioItem>;
  activeScenarioId?: string | null;
  isPremium: boolean;
  isStartingScenario?: boolean;
  onSelectScenario: (scenarioId: string) => void;
  onEndScenario: () => void;
}

interface StoryScenarioCardProps {
  scenario: StoryScenarioItem;
  isSelected: boolean;
  isActive: boolean;
  isLocked: boolean;
  onSelect: () => void;
}

function StoryScenarioCard({
  scenario,
  isSelected,
  isActive,
  isLocked,
  onSelect,
}: StoryScenarioCardProps) {
  const { t } = useTranslation();
  const bundledSource = STORY_SCENARIO_IMAGES[scenario.id];
  const remoteSource = scenario.imageUrl
    ? {
        uri: scenario.imageUrl,
        cacheKey: scenario.imageCacheKey ?? scenario.imageUrl,
      }
    : undefined;
  const imageSource = remoteSource ?? bundledSource;

  return (
    <Pressable style={{ width: "48.3%" }} onPress={onSelect}>
      <View
        className={`w-full rounded-2xl overflow-hidden bg-surface ${
          isSelected ? "border-2 border-foreground" : "border border-border"
        }`}
        style={{ aspectRatio: 0.92 }}
      >
        {imageSource ? (
          <Image
            source={imageSource}
            placeholder={remoteSource ? bundledSource : undefined}
            placeholderContentFit="cover"
            cachePolicy="memory-disk"
            style={StyleSheet.absoluteFillObject}
            contentFit="cover"
            transition={150}
          />
        ) : null}

        <LinearGradient
          colors={["transparent", "rgba(0,0,0,0.22)", "rgba(0,0,0,0.86)"]}
          locations={[0.28, 0.6, 1]}
          style={StyleSheet.absoluteFillObject}
        />

        <View className="flex-1 justify-between p-2.5">
          <View className="flex-row items-center justify-between gap-1">
            {isActive ? (
              <View className="rounded-full bg-white/90 px-2 py-0.5">
                <Text
                  size="xs"
                  weight="semibold"
                  style={{ color: "#000000", fontSize: 10, lineHeight: 14 }}
                >
                  {t("story.activeBadge")}
                </Text>
              </View>
            ) : (
              <View />
            )}

            {isLocked ? (
              <View className="w-7 h-7 rounded-full bg-black/55 items-center justify-center">
                <Lock size={13} color="#ffffff" />
              </View>
            ) : isSelected ? (
              <View className="w-6 h-6 rounded-full bg-white items-center justify-center">
                <Check size={13} color="#000000" />
              </View>
            ) : null}
          </View>

          <Text
            size="sm"
            weight="semibold"
            style={{ color: "#ffffff", fontSize: 15, lineHeight: 20 }}
            numberOfLines={2}
          >
            {scenario.title}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export function StoryScenariosSheet({
  isOpen,
  onClose,
  scenarios,
  activeScenarioId,
  isPremium,
  isStartingScenario = false,
  onSelectScenario,
  onEndScenario,
}: StoryScenariosSheetProps) {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const backgroundColor = useThemeColor("background");
  const mutedColor = useThemeColor("muted");

  const [selectedScenarioId, setSelectedScenarioId] = useState(
    activeScenarioId || scenarios[0]?.id || "midnight-coffee-rain",
  );

  useEffect(() => {
    if (!isOpen) return;
    if (activeScenarioId) {
      setSelectedScenarioId(activeScenarioId);
      return;
    }
    if (!scenarios.some((s) => s.id === selectedScenarioId) && scenarios[0]) {
      setSelectedScenarioId(scenarios[0].id);
    }
  }, [activeScenarioId, isOpen, scenarios, selectedScenarioId]);

  const selectedScenario =
    scenarios.find((item) => item.id === selectedScenarioId) ?? scenarios[0];
  const isSelectedActive = Boolean(
    selectedScenario && selectedScenario.id === activeScenarioId,
  );
  const isSelectedLocked = Boolean(
    selectedScenario && selectedScenario.isPremium && !isPremium,
  );

  const renderFooter = ({ animatedFooterPosition }: BottomSheetFooterProps) => (
    <BottomSheetFooter animatedFooterPosition={animatedFooterPosition}>
      <View
        className="px-5 pt-3 border-t border-border bg-overlay"
        style={{ paddingBottom: Math.max(bottom, 16) }}
      >
        {selectedScenario ? (
          <Button
            size="lg"
            className="bg-foreground rounded-full"
            isDisabled={isStartingScenario}
            onPress={() => onSelectScenario(selectedScenario.id)}
          >
            {isStartingScenario ? (
              <Spinner size="sm" color={backgroundColor} />
            ) : null}
            <Button.Label className="text-background font-semibold">
              {isSelectedLocked
                ? t("story.unlockWithPro")
                : isSelectedActive
                  ? t("story.restartScene")
                  : t("story.startNamed", { title: selectedScenario.title })}
            </Button.Label>
          </Button>
        ) : null}
      </View>
    </BottomSheetFooter>
  );

  return (
    <CustomBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      snapPoints={["80%", "92%"]}
      scrollBehavior="scrollable"
      footerComponent={renderFooter}
    >
      <View className="flex-1">
        <View className="px-5 pt-4 pb-2.5 flex-row items-center justify-between gap-2">
          <BottomSheet.Title>{t("story.sheetTitle")}</BottomSheet.Title>
          {activeScenarioId ? (
            <Button
              size="sm"
              variant="secondary"
              isDisabled={isStartingScenario}
              onPress={onEndScenario}
            >
              {isStartingScenario ? (
                <Spinner size="sm" color={mutedColor} />
              ) : (
                <X size={14} color={mutedColor} />
              )}
              <Button.Label className="text-foreground">
                {t("story.endScene")}
              </Button.Label>
            </Button>
          ) : null}
        </View>

        <BottomSheetScrollView
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 4,
            paddingBottom: 112,
            gap: 12,
          }}
          showsVerticalScrollIndicator={false}
        >
          <View className="flex-row flex-wrap justify-between gap-y-3">
            {scenarios.map((scenario) => {
              const isActive = scenario.id === activeScenarioId;
              const isSelected = selectedScenario?.id === scenario.id;
              const isLocked = scenario.isPremium && !isPremium;

              return (
                <StoryScenarioCard
                  key={scenario.id}
                  scenario={scenario}
                  isSelected={isSelected}
                  isActive={isActive}
                  isLocked={isLocked}
                  onSelect={() => setSelectedScenarioId(scenario.id)}
                />
              );
            })}
          </View>
        </BottomSheetScrollView>
      </View>
    </CustomBottomSheet>
  );
}
