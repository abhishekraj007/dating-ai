import { useState } from "react";
import { useEventListener } from "expo";
import { useVideoPlayer } from "expo-video";

/**
 * Plays remote audio URLs using expo-video's native player without extra native audio dependencies.
 */
export function useAudioPlayer(
  audioUrl: string | null | undefined,
  fallbackDurationSec = 6,
) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSeconds, setCurrentSeconds] = useState(0);
  const [durationSeconds, setDurationSeconds] = useState(fallbackDurationSec);

  const player = useVideoPlayer(audioUrl ?? null, (instance) => {
    instance.loop = false;
    instance.timeUpdateEventInterval = 0.25;
  });

  useEventListener(player, "playingChange", ({ isPlaying: playing }) => {
    setIsPlaying(playing);
  });

  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    setCurrentSeconds(currentTime);
    if (player.duration > 0) {
      setDurationSeconds(player.duration);
    }
  });

  useEventListener(player, "playToEnd", () => {
    setIsPlaying(false);
    setCurrentSeconds(0);
    player.currentTime = 0;
  });

  const togglePlay = () => {
    if (!audioUrl) return;
    if (player.playing) {
      player.pause();
      return;
    }
    if (
      durationSeconds > 0 &&
      currentSeconds >= Math.max(0, durationSeconds - 0.15)
    ) {
      player.currentTime = 0;
    }
    player.play();
  };

  const progress =
    durationSeconds > 0
      ? Math.min(1, Math.max(0, currentSeconds / durationSeconds))
      : 0;

  return {
    isPlaying,
    progress,
    currentSeconds,
    durationSeconds,
    togglePlay,
  };
}
