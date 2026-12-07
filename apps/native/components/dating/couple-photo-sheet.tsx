import { useEffect, useState } from "react";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BottomSheetFooter,
  BottomSheetScrollView,
  BottomSheetTextInput,
  type BottomSheetFooterProps,
  useBottomSheet,
} from "@gorhom/bottom-sheet";
import {
  BottomSheet,
  Button,
  Chip,
  Spinner,
  useThemeColor,
} from "heroui-native";
import {
  Camera,
  Check,
  Coins,
  Image as ImageIcon,
  Lock,
  Trash2,
} from "lucide-react-native";
import { CustomBottomSheet } from "@/components/bottom-sheet";
import { Text } from "@/components/ui/text";
import { useTranslation } from "@/hooks/use-translation";
import { COUPLE_SCENE_IMAGES } from "./couple-scene-images";

export interface CoupleSceneItem {
  id: string;
  title: string;
  vibe: string;
  summary: string;
  setting: string;
  isPremium: boolean;
  imageUrl?: string | null;
  imageCacheKey?: string | null;
}

interface CouplePhotoSheetProps {
  isOpen: boolean;
  onClose: () => void;
  companionName: string;
  hasSelfie: boolean;
  selfieUrl: string | null;
  isPremium: boolean;
  credits: number;
  hasFreeFirstPhoto: boolean;
  hasFreeWeeklyProPhoto: boolean;
  effectiveCost: number;
  scenes: ReadonlyArray<CoupleSceneItem>;
  initialSceneId?: string | null;
  isUploadingSelfie: boolean;
  isGeneratingPhoto: boolean;
  onPickSelfie: (source: "library" | "camera") => Promise<boolean>;
  onDeleteSelfie: () => Promise<void>;
  onGeneratePhoto: (args: {
    sceneId: string;
    customScene?: string;
  }) => Promise<void>;
  onBuyCredits: () => void;
  onSubscribe: () => void;
}

interface CoupleSceneCardProps {
  scene: CoupleSceneItem;
  isSelected: boolean;
  isLocked: boolean;
  onSelect: () => void;
}

function CoupleSceneCard({
  scene,
  isSelected,
  isLocked,
  onSelect,
}: CoupleSceneCardProps) {
  const bundledSource = COUPLE_SCENE_IMAGES[scene.id];
  const remoteSource = scene.imageUrl
    ? {
        uri: scene.imageUrl,
        cacheKey: scene.imageCacheKey ?? scene.imageUrl,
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
          colors={["transparent", "rgba(0,0,0,0.22)", "rgba(0,0,0,0.84)"]}
          locations={[0.3, 0.62, 1]}
          style={StyleSheet.absoluteFillObject}
        />

        <View className="flex-1 justify-between p-2.5">
          <View className="flex-row justify-end">
            {isLocked ? (
              <View className="w-7 h-7 rounded-full bg-black/55 items-center justify-center">
                <Lock size={13} color="#ffffff" />
              </View>
            ) : isSelected ? (
              <View className="w-6 h-6 rounded-full bg-white items-center justify-center">
                <Check size={13} color="#000000" />
              </View>
            ) : null}
          </View>

          <Text
            className="text-white font-semibold text-[15px] leading-5"
            numberOfLines={2}
          >
            {scene.title}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

interface CouplePhotoSheetBodyProps {
  credits: number;
  hasSelfie: boolean;
  selfieUrl: string | null;
  isPremium: boolean;
  scenes: ReadonlyArray<CoupleSceneItem>;
  selectedSceneId: string;
  onSelectScene: (id: string) => void;
  customScene: string;
  onChangeCustomScene: (text: string) => void;
  isUploadingSelfie: boolean;
  onPickSelfie: (source: "library" | "camera") => Promise<boolean>;
  onDeleteSelfie: () => Promise<void>;
}

function CouplePhotoSheetBody({
  credits,
  hasSelfie,
  selfieUrl,
  isPremium,
  scenes,
  selectedSceneId,
  onSelectScene,
  customScene,
  onChangeCustomScene,
  isUploadingSelfie,
  onPickSelfie,
  onDeleteSelfie,
}: CouplePhotoSheetBodyProps) {
  const { t } = useTranslation();
  const { snapToIndex } = useBottomSheet();
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");
  const borderColor = useThemeColor("border");
  const surfaceColor = useThemeColor("surface");

  return (
    <View className="flex-1">
      <View className="px-5 pt-4 pb-2.5 flex-row items-center justify-between gap-2">
        <BottomSheet.Title>{t("couplePhoto.sheetTitle")}</BottomSheet.Title>
        <Chip size="sm" variant="secondary">
          <Coins size={12} color={mutedColor} />
          <Chip.Label className="text-foreground">{credits} cr</Chip.Label>
        </Chip>
      </View>

      <BottomSheetScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 4,
          paddingBottom: 112,
          gap: 12,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Slim Selfie Row */}
        <View className="rounded-2xl bg-surface border border-border px-3 py-2.5 flex-row items-center justify-between gap-2.5">
          {hasSelfie && selfieUrl ? (
            <>
              <View className="flex-row items-center gap-2.5 flex-1">
                <Image
                  source={{ uri: selfieUrl }}
                  style={{ width: 36, height: 36, borderRadius: 18 }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
                <Text
                  className="text-foreground font-medium text-sm flex-1"
                  numberOfLines={1}
                >
                  {t("couplePhoto.yourSelfie")}
                </Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  isDisabled={isUploadingSelfie}
                  onPress={() => void onPickSelfie("library")}
                >
                  <Button.Label className="text-foreground">
                    {t("couplePhoto.changeSelfie")}
                  </Button.Label>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  isIconOnly
                  isDisabled={isUploadingSelfie}
                  onPress={() => void onDeleteSelfie()}
                  accessibilityLabel={t("couplePhoto.deleteSelfie")}
                >
                  <Trash2 size={15} color={mutedColor} />
                </Button>
              </View>
            </>
          ) : (
            <>
              <Text
                className="text-foreground font-medium text-sm flex-1"
                numberOfLines={1}
              >
                {t("couplePhoto.yourSelfie")}
              </Text>
              <View className="flex-row items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  isDisabled={isUploadingSelfie}
                  onPress={() => void onPickSelfie("library")}
                >
                  {isUploadingSelfie ? (
                    <Spinner size="sm" color={foregroundColor} />
                  ) : (
                    <ImageIcon size={14} color={foregroundColor} />
                  )}
                  <Button.Label className="text-foreground font-medium">
                    {t("couplePhoto.fromLibrary")}
                  </Button.Label>
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  isDisabled={isUploadingSelfie}
                  onPress={() => void onPickSelfie("camera")}
                >
                  <Camera size={14} color={foregroundColor} />
                  <Button.Label className="text-foreground font-medium">
                    {t("couplePhoto.takeSelfie")}
                  </Button.Label>
                </Button>
              </View>
            </>
          )}
        </View>

        {/* Visual 2-Column Scene Grid */}
        <View className="flex-row flex-wrap justify-between gap-y-3">
          {scenes.map((scene) => {
            const isSelected = selectedSceneId === scene.id;
            const isLocked = scene.isPremium && !isPremium;

            return (
              <CoupleSceneCard
                key={scene.id}
                scene={scene}
                isSelected={isSelected}
                isLocked={isLocked}
                onSelect={() => onSelectScene(scene.id)}
              />
            );
          })}
        </View>

        {/* Custom Moment Input */}
        <BottomSheetTextInput
          value={customScene}
          onChangeText={onChangeCustomScene}
          onFocus={() => snapToIndex(1)}
          placeholder={t("couplePhoto.customPlaceholder")}
          placeholderTextColor={mutedColor}
          maxLength={160}
          style={{
            minHeight: 44,
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: 14,
            borderWidth: 1,
            borderColor,
            backgroundColor: surfaceColor,
            color: foregroundColor,
            fontSize: 14,
          }}
        />
      </BottomSheetScrollView>
    </View>
  );
}

export function CouplePhotoSheet({
  isOpen,
  onClose,
  hasSelfie,
  selfieUrl,
  isPremium,
  credits,
  effectiveCost,
  scenes,
  initialSceneId,
  isUploadingSelfie,
  isGeneratingPhoto,
  onPickSelfie,
  onDeleteSelfie,
  onGeneratePhoto,
  onBuyCredits,
  onSubscribe,
}: CouplePhotoSheetProps) {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const backgroundColor = useThemeColor("background");

  const [selectedSceneId, setSelectedSceneId] = useState(
    initialSceneId || scenes[0]?.id || "rainy-cafe-polaroid",
  );

  useEffect(() => {
    if (isOpen && initialSceneId) {
      setSelectedSceneId(initialSceneId);
    }
  }, [initialSceneId, isOpen]);
  const [customScene, setCustomScene] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsCredits, setNeedsCredits] = useState(false);

  const selectedScene =
    scenes.find((scene) => scene.id === selectedSceneId) ?? scenes[0];
  const activeSceneId = selectedScene?.id ?? "rainy-cafe-polaroid";
  const isSelectedSceneLocked = Boolean(selectedScene?.isPremium && !isPremium);
  const isFree = effectiveCost === 0;

  const handleSelectScene = (id: string) => {
    setSelectedSceneId(id);
    if (errorMessage) {
      setErrorMessage(null);
      setNeedsCredits(false);
    }
  };

  const handleGenerate = async () => {
    if (isGeneratingPhoto) return;
    Keyboard.dismiss();
    setErrorMessage(null);
    setNeedsCredits(false);

    if (!hasSelfie) {
      setErrorMessage(t("couplePhoto.uploadFirstError"));
      return;
    }

    if (isSelectedSceneLocked) {
      onSubscribe();
      return;
    }

    if (!isFree && credits < effectiveCost) {
      setNeedsCredits(true);
      setErrorMessage(
        t("couplePhoto.insufficientCredits", { count: effectiveCost }),
      );
      return;
    }

    try {
      await onGeneratePhoto({
        sceneId: activeSceneId,
        customScene: customScene.trim() || undefined,
      });
      setCustomScene("");
      onClose();
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : t("alerts.tryAgainMoment");
      if (msg.includes("Insufficient credits")) {
        setNeedsCredits(true);
        setErrorMessage(
          t("couplePhoto.insufficientCredits", { count: effectiveCost }),
        );
      } else if (msg.includes("Premium required")) {
        onSubscribe();
      } else if (msg.includes("[CONVEX") || msg.includes("Server Error")) {
        setErrorMessage(t("alerts.tryAgainMoment"));
      } else {
        setErrorMessage(msg);
      }
    }
  };

  const renderFooter = ({ animatedFooterPosition }: BottomSheetFooterProps) => (
    <BottomSheetFooter animatedFooterPosition={animatedFooterPosition}>
      <View
        className="px-5 pt-3 border-t border-border bg-overlay gap-2"
        style={{ paddingBottom: Math.max(bottom, 16) }}
      >
        {errorMessage ? (
          <View className="flex-row items-center justify-between gap-2">
            <Text className="text-danger text-xs flex-1" numberOfLines={2}>
              {errorMessage}
            </Text>
            {needsCredits ? (
              <Button size="sm" variant="secondary" onPress={onBuyCredits}>
                <Button.Label className="text-foreground">
                  {t("account.profile.buyCredits")}
                </Button.Label>
              </Button>
            ) : null}
          </View>
        ) : null}

        <Button
          size="lg"
          className="bg-foreground rounded-full"
          isDisabled={isGeneratingPhoto || isUploadingSelfie}
          onPress={() => void handleGenerate()}
        >
          {isGeneratingPhoto ? (
            <Spinner size="sm" color={backgroundColor} />
          ) : null}
          <Button.Label className="text-background font-semibold">
            {isGeneratingPhoto
              ? t("couplePhoto.generatingCta")
              : isSelectedSceneLocked
                ? t("story.unlockWithPro")
                : isFree
                  ? t("couplePhoto.snapFreeCta")
                  : t("couplePhoto.snapPaidCta", { count: effectiveCost })}
          </Button.Label>
        </Button>
      </View>
    </BottomSheetFooter>
  );

  return (
    <CustomBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      snapPoints={["80%", "94%"]}
      scrollBehavior="scrollable"
      keyboardBehavior="fillParent"
      footerComponent={renderFooter}
    >
      <CouplePhotoSheetBody
        credits={credits}
        hasSelfie={hasSelfie}
        selfieUrl={selfieUrl}
        isPremium={isPremium}
        scenes={scenes}
        selectedSceneId={activeSceneId}
        onSelectScene={handleSelectScene}
        customScene={customScene}
        onChangeCustomScene={setCustomScene}
        isUploadingSelfie={isUploadingSelfie}
        onPickSelfie={onPickSelfie}
        onDeleteSelfie={onDeleteSelfie}
      />
    </CustomBottomSheet>
  );
}
