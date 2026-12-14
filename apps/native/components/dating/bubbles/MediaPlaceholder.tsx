import { View } from "react-native";
import { Spinner, useThemeColor } from "heroui-native";
import { Text } from "@/components/ui/text";

const BUBBLE_ROW_MARGIN_BOTTOM = 12;

export const MEDIA_PREVIEW_SIZE = { width: 250, height: 350 };
export const MEDIA_ROW_HEIGHT =
  MEDIA_PREVIEW_SIZE.height + BUBBLE_ROW_MARGIN_BOTTOM;

type MediaPlaceholderProps = {
  width: number;
  height: number;
  showSpinner?: boolean;
  label?: string;
};

export function MediaPlaceholder({
  width,
  height,
  showSpinner = false,
  label,
}: MediaPlaceholderProps) {
  const foregroundColor = useThemeColor("foreground");

  return (
    <View
      style={{ width, height }}
      className="items-center justify-center bg-surface px-4"
    >
      {showSpinner ? <Spinner size="lg" color={foregroundColor} /> : null}
      {label ? (
        <Text size="xs" variant="muted" className="mt-3 text-center">
          {label}
        </Text>
      ) : null}
    </View>
  );
}
