import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import {
  Toast,
  type ToastComponentProps,
  useThemeColor,
} from "heroui-native";
import { AlertCircle, Check, Info } from "lucide-react-native";
import { Text } from "@/components/ui/text";

export type CompactToastTone = "default" | "warning" | "danger" | "success";

export interface CompactToastProps extends ToastComponentProps {
  message: string;
  avatarUrl?: string | null;
  tone?: CompactToastTone;
  actionLabel?: string;
  onAction?: () => void;
}

export function CompactToast({
  message,
  avatarUrl,
  tone = "default",
  actionLabel,
  onAction,
  ...toastProps
}: CompactToastProps) {
  const foregroundColor = useThemeColor("foreground");
  const backgroundColor = useThemeColor("background");
  const dangerColor = useThemeColor("danger");
  const mutedColor = useThemeColor("muted");

  const renderLeading = () => {
    if (avatarUrl) {
      return (
        <Image
          source={{ uri: avatarUrl }}
          cachePolicy="memory-disk"
          contentFit="cover"
          transition={120}
          style={{ width: 18, height: 18, borderRadius: 9 }}
        />
      );
    }

    if (tone === "danger" || tone === "warning") {
      return (
        <AlertCircle
          size={13}
          color={tone === "danger" ? dangerColor : foregroundColor}
        />
      );
    }

    if (tone === "success") {
      return <Check size={13} color={foregroundColor} />;
    }

    return <Info size={13} color={mutedColor} />;
  };

  return (
    <Toast
      {...toastProps}
      placement="top"
      variant="default"
      className="self-center mt-1.5 max-w-[88%] flex-row items-center gap-1.5 rounded-full border border-border bg-overlay px-3 py-1.5 shadow-overlay"
    >
      <View className="shrink-0">{renderLeading()}</View>
      <Text
        size="xs"
        weight="medium"
        style={{ color: foregroundColor }}
        className="shrink"
        numberOfLines={2}
      >
        {message}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={() => {
            toastProps.hide(toastProps.id);
            onAction();
          }}
          className="ml-1 shrink-0 rounded-full bg-foreground px-2.5 py-0.5 active:opacity-80"
        >
          <Text
            size="xs"
            weight="semibold"
            style={{ color: backgroundColor, fontSize: 11, lineHeight: 14 }}
          >
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </Toast>
  );
}
