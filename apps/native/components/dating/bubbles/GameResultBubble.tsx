import { View, Text } from "react-native";
import { Chip, useThemeColor } from "heroui-native";
import { Trophy } from "lucide-react-native";
import type { GameResultData } from "./message-types";
import { useTranslation } from "@/hooks/use-translation";

interface GameResultBubbleProps {
  data: GameResultData;
}

export function GameResultBubble({ data }: GameResultBubbleProps) {
  const { t } = useTranslation();
  const mutedColor = useThemeColor("muted");

  return (
    <View className="items-center px-6 my-3">
      <View className="w-full max-w-[340px] bg-surface border border-border rounded-2xl px-4 py-3.5 gap-2">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5 flex-1">
            <Trophy size={14} color={mutedColor} />
            <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted">
              {t("games.resultLabel")}
            </Text>
          </View>
          <Chip size="sm" variant="secondary">
            <Chip.Label className="text-foreground">+{data.bondXp} XP</Chip.Label>
          </Chip>
        </View>

        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-foreground font-semibold text-base flex-1">
            {data.title}
          </Text>
          <Chip size="sm" variant="secondary">
            <Chip.Label className="text-muted">{data.scoreLabel}</Chip.Label>
          </Chip>
        </View>

        {data.summary ? (
          <Text className="text-muted text-xs leading-4">{data.summary}</Text>
        ) : null}
      </View>
    </View>
  );
}
