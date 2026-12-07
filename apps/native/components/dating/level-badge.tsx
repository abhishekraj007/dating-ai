import { View, Text } from "react-native";

const STAGE_NAMES: Record<number, string> = {
  1: "New Match",
  2: "Spark",
  3: "Crush",
  4: "Close",
  5: "Soulmate",
};

interface LevelBadgeProps {
  level: number; // 1-5
  size?: "sm" | "md";
  showStageName?: boolean;
}

export const LevelBadge = ({
  level,
  size = "sm",
  showStageName = false,
}: LevelBadgeProps) => {
  const getBgColor = () => {
    switch (level) {
      case 1:
        return "bg-zinc-600";
      case 2:
        return "bg-blue-500";
      case 3:
        return "bg-purple-500";
      case 4:
        return "bg-orange-500";
      case 5:
        return "bg-pink-500";
      default:
        return "bg-zinc-600";
    }
  };

  const stageName = STAGE_NAMES[level] ?? STAGE_NAMES[1];

  return (
    <View className="bg-surface rounded-full px-2 py-0.5 border border-border">
      <Text
        className={`text-muted font-semibold ${
          size === "sm" ? "text-[11px]" : "text-xs"
        }`}
      >
        {showStageName ? `Lv.${level} · ${stageName}` : `Lv.${level}`}
      </Text>
    </View>
  );
};
