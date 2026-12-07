import { View, Text } from "react-native";
import { Chip, useThemeColor } from "heroui-native";
import {
  Coffee,
  Disc3,
  Flower2,
  Gem,
  Gift,
  Plane,
  Shirt,
} from "lucide-react-native";
import type { GiftSentData } from "./message-types";
import { useTranslation } from "@/hooks/use-translation";

interface GiftBubbleProps {
  data: GiftSentData;
}

function renderGiftIcon(icon: string | undefined, color: string) {
  switch (icon) {
    case "coffee":
      return <Coffee size={18} color={color} />;
    case "flower":
      return <Flower2 size={18} color={color} />;
    case "disc":
      return <Disc3 size={18} color={color} />;
    case "shirt":
      return <Shirt size={18} color={color} />;
    case "gem":
      return <Gem size={18} color={color} />;
    case "plane":
      return <Plane size={18} color={color} />;
    default:
      return <Gift size={18} color={color} />;
  }
}

export function GiftBubble({ data }: GiftBubbleProps) {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("foreground");

  return (
    <View className="items-center px-6 my-3">
      <View className="w-full max-w-[340px] bg-surface border border-border rounded-2xl px-4 py-3 flex-row items-center gap-3">
        <View className="w-10 h-10 rounded-full bg-foreground/10 items-center justify-center">
          {renderGiftIcon(data.icon, foregroundColor)}
        </View>
        <View className="flex-1 gap-0.5">
          <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted">
            {t("gifts.sentLabel")}
          </Text>
          <Text className="text-foreground font-semibold text-sm">
            {data.giftName}
          </Text>
        </View>
        <Chip size="sm" variant="secondary">
          <Chip.Label className="text-foreground">+{data.bondXp} XP</Chip.Label>
        </Chip>
      </View>
    </View>
  );
}
