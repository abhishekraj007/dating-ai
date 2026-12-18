import { Button, Spinner, useThemeColor } from "heroui-native";
import { useEffect, useState } from "react";
import { ScrollView, Text, View, Pressable } from "react-native";
import { Coins, Check, Crown, Sparkles, Zap } from "lucide-react-native";
import { usePurchases } from "@/contexts/purchases-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { PurchasesStoreProduct } from "react-native-purchases";
import { useTranslation } from "@/hooks/use-translation";
import { useCredits } from "@/hooks/dating/useCredits";
import Animated, {
  FadeInDown,
  FadeInUp,
  ZoomIn,
} from "react-native-reanimated";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function BuyCreditsScreen() {
  const { t } = useTranslation();
  const { name } = useLocalSearchParams<{ name?: string | string[] }>();
  const companionName = Array.isArray(name) ? name[0] : name;
  const title = companionName
    ? t("buyCredits.titleWithName", { name: companionName })
    : t("buyCredits.title");
  const subtitle = companionName
    ? t("buyCredits.subtitleWithName", { name: companionName })
    : t("buyCredits.subtitle");
  const accentColor = useThemeColor("accent");
  const surfaceColor = useThemeColor("surface");
  const foregroundColor = useThemeColor("foreground");
  const accentForeground = useThemeColor("accent-foreground");
  const mutedColor = useThemeColor("muted");

  const router = useRouter();
  const { creditPackages, isLoading, purchaseStoreProduct, presentPaywall } =
    usePurchases();
  const { isPremium } = useCredits();
  const [selectedProduct, setSelectedProduct] =
    useState<PurchasesStoreProduct>();
  const [isPurchasing, setIsPurchasing] = useState(false);

  const sortedPackages = [...creditPackages].sort((a, b) => a.price - b.price);
  const popularIndex = sortedPackages.length >= 3 ? 1 : -1;

  useEffect(() => {
    if (sortedPackages.length === 0) {
      return;
    }

    const hasSelectedProduct = selectedProduct
      ? sortedPackages.some(
          (product) => product.identifier === selectedProduct.identifier,
        )
      : false;

    if (hasSelectedProduct) {
      return;
    }

    const defaultProduct = sortedPackages[0];

    if (defaultProduct) {
      setSelectedProduct(defaultProduct);
    }
  }, [selectedProduct, sortedPackages]);

  const getPopularIndex = () => {
    return popularIndex;
  };

  const handleProPress = async () => {
    const outcome = await presentPaywall();

    if (outcome === "purchased" || outcome === "restored") {
      router.back();
    }
  };

  const handlePurchase = async () => {
    if (!selectedProduct) return;

    try {
      setIsPurchasing(true);
      const didPurchase = await purchaseStoreProduct(selectedProduct);

      if (didPurchase) {
        router.back();
      }
    } catch (error) {
      console.log("Purchase error:", error);
    } finally {
      setIsPurchasing(false);
    }
  };

  return (
    <View className="flex-1 bg-background ">
      {/* Fixed Header */}
      <Animated.View
        entering={FadeInUp.duration(600).springify()}
        className="items-center gap-4 pt-8 pb-6 px-5"
      >
        <View className="relative">
          <View
            className="absolute w-24 h-24 rounded-full opacity-20"
            style={{ backgroundColor: accentColor, top: -2, left: -2 }}
          />
          <View
            className="w-18 h-18 rounded-full items-center justify-center shadow-lg"
            style={{ backgroundColor: accentColor }}
          >
            <Coins size={40} color={accentForeground} strokeWidth={2.5} />
          </View>
          <Animated.View
            entering={ZoomIn.delay(400).springify()}
            className="absolute -top-1 -right-1"
          >
            <Sparkles size={20} color={accentColor} fill={accentColor} />
          </Animated.View>
        </View>

        <View className="gap-2">
          <Text className="text-4xl font-bold text-foreground pr-12">
            {title}
          </Text>
          <Text
            className="text-base leading-6 pr-18"
            style={{ color: mutedColor }}
          >
            {subtitle}
          </Text>
        </View>
      </Animated.View>

      {/* Scrollable Packages */}
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 20,
        }}
      >
        {isLoading ? (
          <View className="py-8 items-center">
            <Spinner size="lg" />
          </View>
        ) : (
          <View className="gap-4">
            {!isPremium ? (
              <View className="rounded-3xl border border-border bg-surface p-4 gap-3">
                <View className="flex-row items-center gap-2">
                  <Crown size={18} color={foregroundColor} />
                  <Text className="text-lg font-bold text-foreground">
                    {t("buyCredits.proBannerTitle")}
                  </Text>
                </View>
                <Text className="text-sm leading-5" style={{ color: mutedColor }}>
                  {t("buyCredits.proBannerSubtitle")}
                </Text>
                <Button size="sm" onPress={() => void handleProPress()}>
                  <Button.Label>{t("buyCredits.proBannerCta")}</Button.Label>
                </Button>
              </View>
            ) : null}
            {!isPremium ? (
              <Text
                className="text-xs font-semibold uppercase tracking-wide"
                style={{ color: mutedColor }}
              >
                {t("buyCredits.orOneTime")}
              </Text>
            ) : null}
            {sortedPackages.map((option, index) => {
              const isSelected =
                selectedProduct?.identifier === option.identifier;
              const isPopular = index === getPopularIndex();
              const delay = index * 100;

              return (
                <AnimatedPressable
                  key={option.identifier}
                  entering={FadeInDown.delay(delay).duration(500).springify()}
                  onPress={() => setSelectedProduct(option)}
                >
                  <View className="relative">
                    {(isPopular || index === 0) && (
                      <Animated.View
                        entering={ZoomIn.delay(delay + 200).springify()}
                        className="absolute -top-3 right-4 px-4 py-1.5 rounded-full z-10 flex-row items-center gap-1 shadow-md"
                        style={{ backgroundColor: accentColor }}
                      >
                        <Zap
                          size={12}
                          color={accentForeground}
                          fill={accentForeground}
                        />
                        <Text className="text-xs font-bold text-accent-foreground">
                          {isPopular
                            ? t("buyCredits.popularBadge")
                            : t("buyCredits.starterBadge")}
                        </Text>
                      </Animated.View>
                    )}

                    <View
                      className="rounded-3xl overflow-hidden"
                      style={{
                        shadowColor: isSelected ? accentColor : "#000",
                        shadowOffset: { width: 0, height: 4 },
                        shadowOpacity: isSelected ? 0.3 : 0.1,
                        shadowRadius: isSelected ? 12 : 8,
                        elevation: isSelected ? 8 : 4,
                      }}
                    >
                      <View
                        className="px-6 py-4 border-2"
                        style={{
                          backgroundColor: isSelected
                            ? accentColor
                            : surfaceColor,
                          borderColor: isSelected ? accentColor : "transparent",
                        }}
                      >
                        <PackageContent
                          option={option}
                          isSelected={isSelected}
                          foregroundColor={foregroundColor}
                          accentForeground={accentForeground}
                        />
                      </View>
                    </View>
                  </View>
                </AnimatedPressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Fixed Footer */}
      <Animated.View
        entering={FadeInUp.delay(400).duration(600).springify()}
        className="px-5 pt-4 pb-8"
      >
        <Button
          variant="primary"
          size="lg"
          onPress={handlePurchase}
          isDisabled={!selectedProduct || isPurchasing}
          className="w-full shadow-lg"
        >
          {isPurchasing ? (
            <View className="flex-row items-center gap-2">
              <Spinner size="sm" color={accentForeground} />
              <Text className="text-accent-foreground font-semibold text-base">
                Processing...
              </Text>
            </View>
          ) : (
            <>
              {selectedProduct && (
                <Coins size={20} color={accentForeground} strokeWidth={2.5} />
              )}
              <Text className="text-accent-foreground font-semibold text-base">
                {selectedProduct
                  ? `Buy ${selectedProduct.title}`
                  : "Select a Package"}
              </Text>
            </>
          )}
        </Button>
      </Animated.View>
    </View>
  );
}

// Separate component for package content
const PackageContent: React.FC<{
  option: PurchasesStoreProduct;
  isSelected: boolean;
  foregroundColor: string;
  accentForeground: string;
}> = ({ option, isSelected, foregroundColor, accentForeground }) => {
  return (
    <View className="flex-row items-center justify-between">
      <View className="gap-2 flex-1">
        <Text
          className="text-2xl font-bold"
          style={{
            color: isSelected ? accentForeground : foregroundColor,
          }}
        >
          {option.title}
        </Text>
        <Text
          className="text-lg font-semibold"
          style={{
            color: isSelected ? accentForeground : foregroundColor,
            opacity: isSelected ? 0.9 : 0.7,
          }}
        >
          {option.priceString}
        </Text>
      </View>

      {/* Checkbox */}
      <View
        className="w-10 h-10 rounded-full items-center justify-center"
        style={{
          backgroundColor: isSelected ? accentForeground : "transparent",
          borderWidth: 2,
          borderColor: isSelected ? accentForeground : foregroundColor + "40",
        }}
      >
        {isSelected && (
          <Animated.View entering={ZoomIn.duration(200).springify()}>
            <Check
              size={20}
              color={isSelected ? "#000" : foregroundColor}
              strokeWidth={3}
            />
          </Animated.View>
        )}
      </View>
    </View>
  );
};
