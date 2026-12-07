import { View, Text } from "react-native";
import { Chip, useThemeColor } from "heroui-native";
import { Heart } from "lucide-react-native";
import type { LevelUpData } from "./message-types";
import { useTranslation } from "@/hooks/use-translation";

interface LevelUpBubbleProps {
  data: LevelUpData;
}

export function LevelUpBubble({ data }: LevelUpBubbleProps) {
  const { t } = useTranslation();
  const accentColor = useThemeColor("accent");

  return (
    <View className="items-center px-6 my-3">
      <View className="w-full max-w-[320px] bg-surface border border-border rounded-2xl px-4 py-3.5 items-center gap-2">
        <View className="flex-row items-center gap-1.5">
          <Heart size={15} color={accentColor} fill={accentColor} />
          <Text className="text-foreground font-semibold text-sm">
            {t("engagement.levelUpTitle", {
              level: data.level,
              stage: data.stageName,
            })}
          </Text>
        </View>
        {data.bonusCredits ? (
          <Chip size="sm" variant="secondary">
            <Chip.Label className="text-foreground">
              {t("engagement.levelUpBonus", { count: data.bonusCredits })}
            </Chip.Label>
          </Chip>
        ) : null}
      </View>
    </View>
  );
}
