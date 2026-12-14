import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BottomSheetFooter,
  BottomSheetScrollView,
  type BottomSheetFooterProps,
} from "@gorhom/bottom-sheet";
import {
  BottomSheet,
  Button,
  Spinner,
  useThemeColor,
} from "heroui-native";
import { Check, Coins, Mic } from "lucide-react-native";
import { CustomBottomSheet } from "@/components/bottom-sheet";
import { Text } from "@/components/ui/text";
import { useAppToast } from "@/hooks/use-app-toast";
import { useTranslation } from "@/hooks/use-translation";
import { GIFT_IMAGES } from "./gift-images";

export interface GiftCatalogEntry {
  id: string;
  name: string;
  credits: number;
  effectiveCredits: number;
  bondXp: number;
  tagline: string;
  icon: string;
  includesVoiceNote: boolean;
  imageUrl?: string | null;
  imageCacheKey?: string | null;
}

interface GiftStoreSheetProps {
  isOpen: boolean;
  onClose: () => void;
  companionName: string;
  companionAvatarUrl?: string | null;
  isPremium: boolean;
  credits: number;
  gifts: ReadonlyArray<GiftCatalogEntry>;
  isSendingGift: boolean;
  onSendGift: (giftId: string) => Promise<unknown>;
  onBuyCredits: () => void;
  onSubscribe: () => void;
}

interface GiftCardProps {
  gift: GiftCatalogEntry;
  isSelected: boolean;
  onSelect: () => void;
}

function GiftCard({ gift, isSelected, onSelect }: GiftCardProps) {
  const bundledSource = GIFT_IMAGES[gift.id];
  const remoteSource = gift.imageUrl
    ? {
        uri: gift.imageUrl,
        cacheKey: gift.imageCacheKey ?? gift.imageUrl,
      }
    : undefined;
  const imageSource = remoteSource ?? bundledSource;

  return (
    <Pressable style={{ width: "48.3%" }} onPress={onSelect}>
      <View
        className={`w-full rounded-2xl overflow-hidden bg-surface ${
          isSelected ? "border-2 border-foreground" : "border border-border"
        }`}
        style={{ aspectRatio: 0.92 }}
      >
        {imageSource ? (
          <Image
            source={imageSource}
            placeholder={remoteSource ? bundledSource : undefined}
            placeholderContentFit="cover"
            cachePolicy="memory-disk"
            style={StyleSheet.absoluteFillObject}
            contentFit="cover"
            transition={150}
          />
        ) : null}

        <LinearGradient
          colors={["transparent", "rgba(0,0,0,0.22)", "rgba(0,0,0,0.86)"]}
          locations={[0.28, 0.6, 1]}
          style={StyleSheet.absoluteFillObject}
        />

        <View className="flex-1 justify-between p-2.5">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-1 rounded-full bg-black/55 px-2 py-0.5">
              {gift.includesVoiceNote ? (
                <Mic size={10} color="#ffffff" />
              ) : null}
              <Text
                size="xs"
                weight="semibold"
                style={{ color: "#ffffff", fontSize: 11, lineHeight: 14 }}
              >
                +{gift.bondXp} XP
              </Text>
            </View>

            {isSelected ? (
              <View className="w-6 h-6 rounded-full bg-white items-center justify-center">
                <Check size={13} color="#000000" />
              </View>
            ) : null}
          </View>

          <View className="gap-0.5">
            <Text
              size="sm"
              weight="semibold"
              style={{ color: "#ffffff", fontSize: 15, lineHeight: 20 }}
              numberOfLines={1}
            >
              {gift.name}
            </Text>
            <Text
              size="xs"
              weight="medium"
              style={{ color: "rgba(255,255,255,0.82)" }}
            >
              {gift.effectiveCredits} cr
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export function GiftStoreSheet({
  isOpen,
  onClose,
  companionAvatarUrl,
  credits,
  gifts,
  isSendingGift,
  onSendGift,
  onBuyCredits,
}: GiftStoreSheetProps) {
  const { t } = useTranslation();
  const { showToast } = useAppToast();
  const { bottom } = useSafeAreaInsets();
  const backgroundColor = useThemeColor("background");
  const mutedColor = useThemeColor("muted");

  const [selectedGiftId, setSelectedGiftId] = useState(
    gifts[0]?.id ?? "matcha-latte",
  );
  const [sendingGiftId, setSendingGiftId] = useState<string | null>(null);

  const selectedGift =
    gifts.find((gift) => gift.id === selectedGiftId) ?? gifts[0];
  const canAffordSelected = selectedGift
    ? credits >= selectedGift.effectiveCredits
    : false;

  const handleSelectGift = (id: string) => {
    setSelectedGiftId(id);
  };

  const handleSendSelected = async () => {
    if (!selectedGift || isSendingGift || sendingGiftId) return;

    if (credits < selectedGift.effectiveCredits) {
      onBuyCredits();
      return;
    }

    setSendingGiftId(selectedGift.id);
    try {
      await onSendGift(selectedGift.id);
      onClose();
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : t("toast.tryAgainCharacter");
      const isCredits = msg.includes("Insufficient credits");
      const cleanMessage = isCredits
        ? t("toast.insufficientCreditsCharacter", {
            count: selectedGift.effectiveCredits,
          })
        : msg.includes("[CONVEX") || msg.includes("Server Error")
          ? t("toast.tryAgainCharacter")
          : msg;
      showToast({
        message: cleanMessage,
        avatarUrl: companionAvatarUrl,
        tone: isCredits ? "warning" : "danger",
        actionLabel: isCredits ? t("toast.topUpAction") : undefined,
        onAction: isCredits ? onBuyCredits : undefined,
      });
    } finally {
      setSendingGiftId(null);
    }
  };

  const renderFooter = ({ animatedFooterPosition }: BottomSheetFooterProps) => (
    <BottomSheetFooter animatedFooterPosition={animatedFooterPosition}>
      <View
        className="px-5 pt-3 border-t border-border bg-overlay"
        style={{ paddingBottom: Math.max(bottom, 16) }}
      >
        {selectedGift ? (
          <Button
            size="lg"
            className="bg-foreground rounded-full"
            isDisabled={isSendingGift || Boolean(sendingGiftId)}
            onPress={() => void handleSendSelected()}
          >
            {sendingGiftId ? (
              <Spinner size="sm" color={backgroundColor} />
            ) : null}
            <Button.Label className="text-background font-semibold">
              {canAffordSelected
                ? t("gifts.sendNamedPrice", {
                    name: selectedGift.name,
                    count: selectedGift.effectiveCredits,
                  })
                : `${t("credits.buyCredits")} (${selectedGift.effectiveCredits} cr)`}
            </Button.Label>
          </Button>
        ) : null}
      </View>
    </BottomSheetFooter>
  );

  return (
    <CustomBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      snapPoints={["80%", "92%"]}
      scrollBehavior="scrollable"
      footerComponent={renderFooter}
    >
      <View className="flex-1">
        <View className="px-5 pt-4 pb-2.5 flex-row items-center justify-between gap-2">
          <BottomSheet.Title>{t("gifts.sheetTitleShort")}</BottomSheet.Title>
          <Button size="sm" variant="secondary" onPress={onBuyCredits}>
            <Coins size={13} color={mutedColor} />
            <Button.Label className="text-foreground">{credits} cr</Button.Label>
          </Button>
        </View>

        <BottomSheetScrollView
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 4,
            paddingBottom: 112,
            gap: 12,
          }}
          showsVerticalScrollIndicator={false}
        >
          <View className="flex-row flex-wrap justify-between gap-y-3">
            {gifts.map((gift) => (
              <GiftCard
                key={gift.id}
                gift={gift}
                isSelected={selectedGift?.id === gift.id}
                onSelect={() => handleSelectGift(gift.id)}
              />
            ))}
          </View>
        </BottomSheetScrollView>
      </View>
    </CustomBottomSheet>
  );
}
