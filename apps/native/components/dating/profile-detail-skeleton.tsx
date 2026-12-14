import { StatusBar, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Skeleton, colorKit, useThemeColor } from "heroui-native";
import { X } from "lucide-react-native";

const PERSONALITY_CHIP_WIDTHS = [96, 80, 96, 96] as const;
const INTEREST_CHIP_WIDTHS = [80, 68, 84, 80, 80, 68, 84] as const;
const BIO_LINE_WIDTHS = ["100%", "100%", "92%", "75%"] as const;

interface ProfileDetailSkeletonProps {
  headerHeight: number;
  photoWidth: number;
  bottomBarPadding: number;
  onBack: () => void;
}

export function ProfileDetailSkeleton({
  headerHeight,
  photoWidth,
  bottomBarPadding,
  onBack,
}: ProfileDetailSkeletonProps) {
  const insets = useSafeAreaInsets();
  const backgroundColor = useThemeColor("background");
  const transparentBackground = colorKit.setAlpha(backgroundColor, 0).hex();

  return (
    <View className="flex-1 bg-background">
      <StatusBar barStyle="light-content" />

      <View
        style={{
          position: "absolute",
          top: insets.top + 16,
          left: 16,
          zIndex: 10,
        }}
      >
        <Button
          variant="secondary"
          size="sm"
          isIconOnly
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
          onPress={onBack}
          className="rounded-full"
        >
          <X size={20} color="#fff" />
        </Button>
      </View>

      <View style={{ height: headerHeight }} className="overflow-hidden">
        <Skeleton
          style={{ width: "100%", height: "100%" }}
          className="rounded-none"
        />
        <LinearGradient
          colors={[transparentBackground, backgroundColor]}
          style={styles.heroBottomGradient}
          pointerEvents="none"
        />
      </View>

      <View className="z-50 -mt-24 gap-6 overflow-hidden px-4">
        <View className="gap-1.5">
          <View className="h-10 flex-row items-center gap-2">
            <Skeleton className="h-8 w-52 rounded-lg" />
            <Skeleton className="h-6 w-12 rounded-lg" />
          </View>
          <View className="h-[22px] justify-center">
            <Skeleton className="h-4 w-40 rounded-md" />
          </View>
        </View>

        <View>
          <View className="mb-2 h-[22px] justify-center">
            <Skeleton className="h-4 w-20 rounded-md" />
          </View>
          <View className="gap-2">
            {BIO_LINE_WIDTHS.map((width, index) => (
              <Skeleton
                key={index}
                style={{ width }}
                className="h-4 rounded-md"
              />
            ))}
          </View>
        </View>

        <View>
          <View className="mb-2 h-[22px] justify-center">
            <Skeleton className="h-4 w-24 rounded-md" />
          </View>
          <View className="flex-row flex-wrap gap-2.5">
            {PERSONALITY_CHIP_WIDTHS.map((width, index) => (
              <Skeleton
                key={index}
                style={{ width }}
                className="h-7 rounded-full"
              />
            ))}
          </View>
        </View>

        <View>
          <View className="mb-2 h-[22px] justify-center">
            <Skeleton className="h-4 w-20 rounded-md" />
          </View>
          <View className="flex-row flex-wrap gap-2.5">
            {INTEREST_CHIP_WIDTHS.map((width, index) => (
              <Skeleton
                key={index}
                style={{ width }}
                className="h-7 rounded-full"
              />
            ))}
          </View>
        </View>

        <View>
          <View className="mb-2 h-[22px] justify-center">
            <Skeleton className="h-4 w-16 rounded-md" />
          </View>
          <View className="flex-row flex-wrap gap-1">
            {[0, 1].map((item) => (
              <Skeleton
                key={item}
                style={{
                  width: photoWidth,
                  height: photoWidth,
                  borderRadius: 12,
                }}
              />
            ))}
          </View>
        </View>
      </View>

      <LinearGradient
        colors={[backgroundColor, transparentBackground]}
        style={styles.topGradient}
        pointerEvents="none"
      />

      <View
        className="absolute bottom-0 left-0 right-0 px-4 pt-3"
        style={{ paddingBottom: bottomBarPadding }}
        pointerEvents="box-none"
      >
        <LinearGradient
          colors={[transparentBackground, backgroundColor]}
          style={styles.bottomFade}
          pointerEvents="none"
        />
        <Skeleton className="h-14 w-full rounded-full" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroBottomGradient: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 200,
  },
  topGradient: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 160,
  },
  bottomFade: {
    ...StyleSheet.absoluteFillObject,
    top: -24,
  },
});
