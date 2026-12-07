import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { Button, Chip, Spinner, useThemeColor } from "heroui-native";
import { Mic, Pause, Play } from "lucide-react-native";
import { useQuery } from "convex/react";
import { api } from "@dating-ai/backend";
import { AIBubbleWrapper } from "./AIBubbleWrapper";
import type { AIBubbleProps, VoiceNoteData } from "./message-types";
import { useAudioPlayer } from "@/hooks/dating/useAudioPlayer";
import { useTranslation } from "@/hooks/use-translation";

interface VoiceNoteBubbleProps extends AIBubbleProps {
  data: VoiceNoteData;
}

const WAVEFORM_BARS = [10, 18, 12, 22, 16, 24, 14, 20, 12, 18, 15, 10];

function formatDuration(seconds: number): string {
  const total = Math.max(1, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function VoiceNoteBubble({
  data,
  avatarUrl,
  profileName,
  time,
}: VoiceNoteBubbleProps) {
  const { t } = useTranslation();
  const accentColor = useThemeColor("accent");
  const backgroundColor = useThemeColor("background");
  const mutedColor = useThemeColor("muted");
  const [showTranscript, setShowTranscript] = useState(false);

  const audioUrl = useQuery(
    api.features.ai.r2Helpers.getVoiceNoteUrl,
    data.audioKey ? { audioKey: data.audioKey } : "skip",
  );

  const { isPlaying, progress, durationSeconds, currentSeconds, togglePlay } =
    useAudioPlayer(audioUrl, data.durationSec);

  const displayTime =
    isPlaying && currentSeconds > 0
      ? formatDuration(currentSeconds)
      : formatDuration(durationSeconds || data.durationSec);

  return (
    <AIBubbleWrapper
      avatarUrl={avatarUrl}
      profileName={profileName}
      time={time}
    >
      <View className="bg-surface border border-border rounded-2xl rounded-tl-sm px-3.5 py-3 gap-2.5 min-w-[235px]">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5">
            <Mic size={13} color={mutedColor} />
            <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted">
              {t("voice.voiceNoteLabel")}
            </Text>
          </View>
          <Chip size="sm" variant="secondary">
            <Chip.Label className="text-foreground">{displayTime}</Chip.Label>
          </Chip>
        </View>

        <View className="flex-row items-center gap-3">
          <Button
            size="sm"
            isIconOnly
            variant="secondary"
            className="rounded-full bg-foreground"
            isDisabled={!audioUrl}
            onPress={togglePlay}
            accessibilityLabel={isPlaying ? t("voice.pause") : t("voice.play")}
          >
            {!audioUrl ? (
              <Spinner size="sm" color={backgroundColor} />
            ) : isPlaying ? (
              <Pause size={16} color={backgroundColor} />
            ) : (
              <Play size={16} color={backgroundColor} />
            )}
          </Button>

          <View className="flex-1 flex-row items-center gap-1 h-7">
            {WAVEFORM_BARS.map((height, index) => {
              const barThreshold = (index + 1) / WAVEFORM_BARS.length;
              const isActive = progress >= barThreshold - 0.04;
              return (
                <View
                  key={index}
                  className="flex-1 rounded-full"
                  style={{
                    height,
                    backgroundColor: isActive ? accentColor : mutedColor,
                    opacity: isActive ? 1 : 0.35,
                  }}
                />
              );
            })}
          </View>
        </View>

        {data.transcript ? (
          <View className="gap-1">
            <Pressable
              onPress={() => setShowTranscript((prev) => !prev)}
              hitSlop={6}
            >
              <Text className="text-xs font-medium text-muted">
                {showTranscript
                  ? t("voice.hideTranscript")
                  : t("voice.showTranscript")}
              </Text>
            </Pressable>
            {showTranscript ? (
              <Text
                selectable
                className="text-foreground/90 text-xs leading-5 pt-0.5"
              >
                "{data.transcript}"
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </AIBubbleWrapper>
  );
}
