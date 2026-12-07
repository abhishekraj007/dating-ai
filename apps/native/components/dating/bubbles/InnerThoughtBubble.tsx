import { View, Text } from "react-native";
import { Chip, useThemeColor } from "heroui-native";
import { Sparkles } from "lucide-react-native";
import { AIBubbleWrapper } from "./AIBubbleWrapper";
import type { AIBubbleProps, InnerThoughtData } from "./message-types";
import { useTranslation } from "@/hooks/use-translation";

interface InnerThoughtBubbleProps extends AIBubbleProps {
  data: InnerThoughtData;
}

export function InnerThoughtBubble({
  data,
  avatarUrl,
  profileName,
  time,
}: InnerThoughtBubbleProps) {
  const { t } = useTranslation();
  const mutedColor = useThemeColor("muted");

  return (
    <AIBubbleWrapper
      avatarUrl={avatarUrl}
      profileName={profileName}
      time={time}
    >
      <View className="bg-surface border border-border rounded-2xl rounded-tl-sm px-4 py-3 gap-2">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5">
            <Sparkles size={13} color={mutedColor} />
            <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted">
              {t("chat.innerThoughtLabel")}
            </Text>
          </View>
          {data.mood ? (
            <Chip size="sm" variant="secondary">
              <Chip.Label className="text-foreground">{data.mood}</Chip.Label>
            </Chip>
          ) : null}
        </View>
        <Text
          selectable
          className="text-foreground/90 italic text-[14px] leading-[21px]"
        >
          "{data.thought}"
        </Text>
      </View>
    </AIBubbleWrapper>
  );
}
