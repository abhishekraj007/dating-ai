import { Pressable, View } from "react-native";
import { Chip, Spinner, useThemeColor } from "heroui-native";
import { Lock, Mic, Play } from "lucide-react-native";
import { AIBubbleWrapper } from "./AIBubbleWrapper";
import type { AIBubbleProps, TeaserVoiceData } from "./message-types";
import { Text } from "@/components/ui/text";
import { useCredits } from "@/hooks/dating/useCredits";
import { useTranslation } from "@/hooks/use-translation";

interface TeaserVoiceBubbleProps extends AIBubbleProps {
  data: TeaserVoiceData;
  onUnlock?: () => void;
  onPlayAsPro?: () => void;
  isGeneratingVoice?: boolean;
}

const WAVEFORM_BARS = [
  8, 16, 11, 22, 14, 24, 10, 19, 25, 13, 18, 9, 15, 11,
];

function formatDuration(seconds: number): string {
  const total = Math.max(1, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function TeaserVoiceBubble({
  data,
  avatarUrl,
  profileName,
  time,
  onUnlock,
  onPlayAsPro,
  isGeneratingVoice = false,
}: TeaserVoiceBubbleProps) {
  const { t } = useTranslation();
  const { isPremium } = useCredits();
  const backgroundColor = useThemeColor("background");
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");

  const previewSnippet = data.previewText
    ? `${data.previewText.slice(0, 34).trim()}...`
    : null;

  const handlePress = () => {
    if (isPremium) {
      onPlayAsPro?.();
      return;
    }
    onUnlock?.();
  };

  return (
    <AIBubbleWrapper
      avatarUrl={avatarUrl}
      profileName={profileName}
      time={time}
    >
      <Pressable
        onPress={handlePress}
        disabled={isPremium && isGeneratingVoice}
        className="bg-surface border border-border rounded-2xl rounded-tl-sm px-3.5 py-3 gap-2.5 min-w-[245px] active:opacity-80"
      >
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5">
            <Mic size={13} color={mutedColor} />
            <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted">
              {t("teaserVoice.label")}
            </Text>
          </View>
          <Chip size="sm" variant="secondary">
            <Chip.Label className="text-foreground">
              {formatDuration(data.durationSec)}
            </Chip.Label>
          </Chip>
        </View>

        <View className="flex-row items-center gap-3">
          <View className="h-9 w-9 rounded-full bg-foreground items-center justify-center shrink-0">
            {isPremium ? (
              isGeneratingVoice ? (
                <Spinner size="sm" color={backgroundColor} />
              ) : (
                <Play size={15} color={backgroundColor} fill={backgroundColor} />
              )
            ) : (
              <Lock size={15} color={backgroundColor} />
            )}
          </View>

          <View className="flex-1 flex-row items-center gap-1 h-7">
            {WAVEFORM_BARS.map((height, index) => (
              <View
                key={index}
                className="flex-1 rounded-full"
                style={{
                  height,
                  backgroundColor: isPremium ? foregroundColor : mutedColor,
                  opacity: isPremium ? 0.85 : 0.4,
                }}
              />
            ))}
          </View>
        </View>

        {isPremium ? (
          <Text size="xs" variant="muted">
            {isGeneratingVoice
              ? t("teaserVoice.generating")
              : t("teaserVoice.tapToPlayPro", {
                  name: profileName ?? t("chat.thisAi"),
                })}
          </Text>
        ) : (
          <View className="gap-2">
            {previewSnippet ? (
              <Text size="xs" variant="muted" className="italic">
                &ldquo;{previewSnippet}&rdquo;
              </Text>
            ) : null}
            <View className="self-start flex-row items-center gap-1.5 rounded-full bg-foreground px-3 py-1.5">
              <Lock size={11} color={backgroundColor} />
              <Text
                size="xs"
                weight="semibold"
                style={{ color: backgroundColor }}
              >
                {t("teaserVoice.tapToListen")}
              </Text>
            </View>
          </View>
        )}
      </Pressable>
    </AIBubbleWrapper>
  );
}
