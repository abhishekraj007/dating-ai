import { Pressable, View } from "react-native";
import { Crown } from "lucide-react-native";
import { Text } from "@/components/ui/text";
import { cn } from "heroui-native";
import { useTranslation } from "@/hooks/use-translation";

interface FreeMessagesPillProps {
  remaining: number;
  onPress: () => void;
}

export function FreeMessagesPill({ remaining, onPress }: FreeMessagesPillProps) {
  const { t } = useTranslation();
  const isOut = remaining <= 0;

  return (
    <Pressable
      onPress={onPress}
      className="mx-4 mb-2 flex-row items-center justify-between rounded-full border border-border bg-surface px-3.5 py-2 active:opacity-75"
    >
      <View className="flex-row items-center gap-2">
        <View
          className={cn(
            "h-2 w-2 rounded-full",
            isOut ? "bg-danger" : "bg-warning",
          )}
        />
        <Text size="xs" weight="medium">
          {isOut
            ? t("chat.outOfFreeMessages")
            : t("chat.freeMessagesLeft", { count: remaining })}
        </Text>
      </View>
      <View className="flex-row items-center gap-1">
        <Crown size={12} color="#f59e0b" />
        <Text size="xs" weight="semibold">
          {t("chat.unlockUnlimited")}
        </Text>
      </View>
    </Pressable>
  );
}
