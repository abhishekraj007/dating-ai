import { View, Text } from "react-native";
import { Chip, useThemeColor } from "heroui-native";
import { BookHeart } from "lucide-react-native";
import type { StoryStartData } from "./message-types";
import { useTranslation } from "@/hooks/use-translation";

interface StoryStartBubbleProps {
  data: StoryStartData;
}

export function StoryStartBubble({ data }: StoryStartBubbleProps) {
  const { t } = useTranslation();
  const mutedColor = useThemeColor("muted");

  return (
    <View className="items-center px-6 my-3">
      <View className="w-full max-w-[340px] bg-surface border border-border rounded-2xl px-4 py-3.5 gap-1.5">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5">
            <BookHeart size={14} color={mutedColor} />
            <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted">
              {t("story.sceneStarted")}
            </Text>
          </View>
          {data.vibe ? (
            <Chip size="sm" variant="secondary">
              <Chip.Label className="text-foreground">{data.vibe}</Chip.Label>
            </Chip>
          ) : null}
        </View>
        <Text className="text-foreground font-semibold text-base">
          {data.title}
        </Text>
        {data.summary ? (
          <Text className="text-muted text-xs leading-4">{data.summary}</Text>
        ) : null}
      </View>
    </View>
  );
}
