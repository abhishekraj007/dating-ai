import { useState } from "react";
import { Keyboard, View } from "react-native";
import {
  BottomSheetScrollView,
  BottomSheetTextInput,
  useBottomSheet,
} from "@gorhom/bottom-sheet";
import {
  BottomSheet,
  Button,
  Card,
  Chip,
  Spinner,
  Tabs,
  TextField,
  useThemeColor,
} from "heroui-native";
import {
  BookOpen,
  Brain,
  Camera,
  Crown,
  Flame,
  Gift,
  Heart,
  Lock,
  Plus,
  Trash2,
} from "lucide-react-native";
import type { Id } from "@dating-ai/backend/convex/_generated/dataModel";
import { CustomBottomSheet } from "@/components/bottom-sheet";
import { ZoomableImage } from "@/components/zoomable-image";
import { Text } from "@/components/ui/text";
import { useCredits } from "@/hooks/dating/useCredits";
import type { MemoryCategory } from "@/hooks/dating/useEngagement";
import { useAppToast } from "@/hooks/use-app-toast";
import { useTranslation } from "@/hooks/use-translation";

type EngagementSnapshot = {
  isPremium: boolean;
  relationshipLevel: number;
  relationshipStage: {
    level: number;
    name: string;
    tagline: string;
    perk: string;
  };
  relationshipProgressPercent: number;
  messagesToNextLevel: number;
  compatibilityScore: number;
  messageCount: number;
  memories: Array<{
    _id: Id<"conversationMemories">;
    fact: string;
    category: MemoryCategory;
    source: "auto" | "user";
  }>;
  diaryEntries: Array<{
    _id: Id<"characterDiaryEntries">;
    title: string;
    entry: string;
    mood: string;
    dateKey: string;
    isLockedPreview?: boolean;
  }>;
  todayDateKey: string;
  gifts?: Array<{
    _id: string;
    giftId: string;
    giftName: string;
    bondXp: number;
    createdAt: number;
  }>;
  totalGiftsSent?: number;
};

interface CoupleAlbumPhoto {
  _id: Id<"couplePhotos">;
  sceneTitle: string;
  imageUrl: string | null;
  isLocked: boolean;
}

interface MemoriesSheetProps {
  isOpen: boolean;
  onClose: () => void;
  companionName: string;
  companionAvatarUrl?: string | null;
  engagement: EngagementSnapshot | null | undefined;
  couplePhotos?: CoupleAlbumPhoto[];
  onOpenCouplePhotoSheet?: () => void;
  onAddMemory: (fact: string, category?: MemoryCategory) => Promise<unknown>;
  onDeleteMemory: (memoryId: Id<"conversationMemories">) => Promise<void>;
  onGenerateDiary: () => Promise<unknown>;
  onSubscribe: () => void;
}

const CATEGORY_LABELS: Record<MemoryCategory, string> = {
  about_you: "About You",
  preferences: "Preferences",
  moments: "Moments",
  inside_jokes: "Inside Jokes",
};

function MemoriesSheetBody({
  companionName,
  companionAvatarUrl,
  engagement,
  couplePhotos = [],
  onOpenCouplePhotoSheet,
  onAddMemory,
  onDeleteMemory,
  onGenerateDiary,
  onSubscribe,
}: Omit<MemoriesSheetProps, "isOpen" | "onClose">) {
  const { t } = useTranslation();
  const { showToast } = useAppToast();
  const { snapToIndex } = useBottomSheet();
  const mutedColor = useThemeColor("muted");
  const foregroundColor = useThemeColor("foreground");
  const backgroundColor = useThemeColor("background");
  const borderColor = useThemeColor("border");
  const surfaceColor = useThemeColor("surface");
  const { currentStreak, longestStreak } = useCredits();

  const [activeTab, setActiveTab] = useState("bond");
  const [newFact, setNewFact] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<MemoryCategory>("about_you");
  const [isAddingMemory, setIsAddingMemory] = useState(false);
  const [deletingMemoryId, setDeletingMemoryId] = useState<string | null>(null);
  const [isGeneratingDiary, setIsGeneratingDiary] = useState(false);

  const isPremium = engagement?.isPremium ?? false;
  const hasTodayDiary = Boolean(
    engagement?.diaryEntries.some(
      (item) => item.dateKey === engagement.todayDateKey,
    ),
  );

  const handleDeleteMemory = async (memoryId: Id<"conversationMemories">) => {
    if (deletingMemoryId) return;
    setDeletingMemoryId(String(memoryId));
    try {
      await onDeleteMemory(memoryId);
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : t("toast.tryAgainCharacter");
      showToast({
        message:
          msg.includes("[CONVEX") || msg.includes("Server Error")
            ? t("toast.tryAgainCharacter")
            : msg,
        avatarUrl: companionAvatarUrl,
        tone: "danger",
      });
    } finally {
      setDeletingMemoryId(null);
    }
  };

  const handleAddMemory = async () => {
    const trimmed = newFact.trim();
    if (!trimmed || isAddingMemory) return;
    setIsAddingMemory(true);
    try {
      await onAddMemory(trimmed, selectedCategory);
      setNewFact("");
      Keyboard.dismiss();
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : t("toast.memoryAddFailed");
      showToast({
        message:
          msg.includes("[CONVEX") || msg.includes("Server Error")
            ? t("toast.memoryAddFailed")
            : msg,
        avatarUrl: companionAvatarUrl,
        tone: "danger",
      });
    } finally {
      setIsAddingMemory(false);
    }
  };

  const handleGenerateDiary = async () => {
    if (isGeneratingDiary) return;
    setIsGeneratingDiary(true);
    try {
      await onGenerateDiary();
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : t("toast.diaryFailed");
      showToast({
        message:
          msg.includes("[CONVEX") || msg.includes("Server Error")
            ? t("toast.diaryFailed")
            : msg,
        avatarUrl: companionAvatarUrl,
        tone: "danger",
      });
    } finally {
      setIsGeneratingDiary(false);
    }
  };

  return (
    <View className="flex-1 px-5 pt-5">
      <View className="flex-row items-center justify-between mb-3">
        <BottomSheet.Title>
          {t("engagement.sheetTitle", { name: companionName })}
        </BottomSheet.Title>
        {isPremium ? (
          <Chip size="sm" variant="secondary">
            <Crown size={12} color={foregroundColor} />
            <Chip.Label className="text-foreground">Pro</Chip.Label>
          </Chip>
        ) : null}
      </View>

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        variant="primary"
        className="flex-1"
      >
        <Tabs.List className="mb-3">
          <Tabs.Indicator />
          <Tabs.Trigger value="bond" className="flex-1">
            <Tabs.Label className="text-xs" numberOfLines={1}>
              {t("engagement.tabBond")}
            </Tabs.Label>
          </Tabs.Trigger>
          <Tabs.Trigger value="memories" className="flex-1">
            <Tabs.Label className="text-xs" numberOfLines={1}>
              {t("engagement.tabMemoriesShort")}
            </Tabs.Label>
          </Tabs.Trigger>
          <Tabs.Trigger value="album" className="flex-1">
            <Tabs.Label className="text-xs" numberOfLines={1}>
              {t("couplePhoto.albumTab")}
            </Tabs.Label>
          </Tabs.Trigger>
          <Tabs.Trigger value="diary" className="flex-1">
            <Tabs.Label className="text-xs" numberOfLines={1}>
              {t("engagement.tabDiary")}
            </Tabs.Label>
          </Tabs.Trigger>
        </Tabs.List>

        <BottomSheetScrollView
          contentContainerStyle={{ paddingBottom: 36, gap: 12 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {!engagement ? (
            <View className="py-10 items-center">
              <Spinner size="lg" />
            </View>
          ) : (
            <>
              <Tabs.Content value="bond" className="gap-3">
                <Card
                  variant="secondary"
                  className="rounded-2xl border border-border"
                >
                  <Card.Body className="gap-3">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <Heart size={16} color={foregroundColor} />
                        <Text className="text-foreground font-semibold text-base">
                          Lv.{engagement.relationshipLevel} ·{" "}
                          {engagement.relationshipStage.name}
                        </Text>
                      </View>
                      <Chip size="sm" variant="secondary">
                        <Chip.Label className="text-foreground">
                          {engagement.compatibilityScore}% Match
                        </Chip.Label>
                      </Chip>
                    </View>

                    <Text className="text-muted text-xs leading-5">
                      {engagement.relationshipStage.tagline} —{" "}
                      {engagement.relationshipStage.perk}
                    </Text>

                    <View className="gap-1.5">
                      <View className="h-2 w-full rounded-full bg-foreground/15 overflow-hidden">
                        <View
                          className="h-full rounded-full bg-foreground"
                          style={{
                            width: `${engagement.relationshipProgressPercent}%`,
                          }}
                        />
                      </View>
                      <Text className="text-muted text-xs">
                        {engagement.messagesToNextLevel > 0
                          ? t("engagement.messagesToNext", {
                              count: engagement.messagesToNextLevel,
                            })
                          : t("engagement.maxLevelReached")}
                      </Text>
                    </View>
                  </Card.Body>
                </Card>

                <Card
                  variant="secondary"
                  className="rounded-2xl border border-border"
                >
                  <Card.Body className="flex-row items-center justify-between gap-3">
                    <View className="flex-1 gap-1">
                      <View className="flex-row items-center gap-1.5">
                        <Flame size={15} color={foregroundColor} />
                        <Text className="text-foreground font-semibold text-sm">
                          {t("streak.title", { count: currentStreak })}
                        </Text>
                      </View>
                      <Text className="text-muted text-xs">
                        {t("engagement.streakBest", {
                          best: longestStreak,
                          messages: engagement.messageCount,
                        })}
                      </Text>
                    </View>
                    {!isPremium ? (
                      <Button size="sm" variant="secondary" onPress={onSubscribe}>
                        <Crown size={14} color={foregroundColor} />
                        <Button.Label className="text-foreground">
                          {t("streak.goPro")}
                        </Button.Label>
                      </Button>
                    ) : null}
                  </Card.Body>
                </Card>

                {(engagement.gifts?.length ?? 0) > 0 ? (
                  <Card
                    variant="secondary"
                    className="rounded-2xl border border-border"
                  >
                    <Card.Body className="gap-2">
                      <View className="flex-row items-center justify-between">
                        <View className="flex-row items-center gap-1.5">
                          <Gift size={15} color={mutedColor} />
                          <Text className="text-foreground font-semibold text-sm">
                            {t("engagement.giftsReceivedTitle")}
                          </Text>
                        </View>
                        <Chip size="sm" variant="secondary">
                          <Chip.Label className="text-foreground">
                            {engagement.totalGiftsSent ??
                              engagement.gifts!.length}
                          </Chip.Label>
                        </Chip>
                      </View>
                      <View className="flex-row flex-wrap gap-1.5">
                        {engagement.gifts!.slice(0, 6).map((gift) => (
                          <Chip key={gift._id} size="sm" variant="secondary">
                            <Chip.Label className="text-foreground">
                              {gift.giftName} (+{gift.bondXp} XP)
                            </Chip.Label>
                          </Chip>
                        ))}
                      </View>
                    </Card.Body>
                  </Card>
                ) : null}
              </Tabs.Content>

              <Tabs.Content value="memories" className="gap-3">
                <Card
                  variant="secondary"
                  className="rounded-2xl border border-border"
                >
                  <Card.Body className="gap-3">
                    <View className="flex-row items-center gap-2">
                      <Brain size={16} color={foregroundColor} />
                      <Text className="text-foreground font-semibold text-sm">
                        {t("engagement.teachMemoryTitle")}
                      </Text>
                    </View>

                    <View className="flex-row flex-wrap gap-1.5">
                      {(Object.keys(CATEGORY_LABELS) as Array<MemoryCategory>).map(
                        (category) => (
                          <Chip
                            key={category}
                            size="sm"
                            variant={
                              selectedCategory === category
                                ? "primary"
                                : "secondary"
                            }
                            className={
                              selectedCategory === category
                                ? "bg-foreground"
                                : undefined
                            }
                            onPress={() => setSelectedCategory(category)}
                          >
                            <Chip.Label
                              className={
                                selectedCategory === category
                                  ? "text-background font-semibold"
                                  : "text-muted"
                              }
                            >
                              {CATEGORY_LABELS[category]}
                            </Chip.Label>
                          </Chip>
                        ),
                      )}
                    </View>

                    <View className="flex-row items-center gap-2">
                      <TextField className="flex-1">
                        <BottomSheetTextInput
                          value={newFact}
                          onChangeText={setNewFact}
                          onFocus={() => snapToIndex(1)}
                          placeholder={t("engagement.memoryPlaceholder")}
                          placeholderTextColor={mutedColor}
                          style={{
                            minHeight: 42,
                            paddingHorizontal: 12,
                            paddingVertical: 10,
                            borderRadius: 14,
                            borderWidth: 1,
                            borderColor,
                            backgroundColor: surfaceColor,
                            color: foregroundColor,
                            fontSize: 14,
                          }}
                        />
                      </TextField>
                      <Button
                        size="sm"
                        isIconOnly
                        className="bg-foreground"
                        onPress={handleAddMemory}
                        isDisabled={isAddingMemory || !newFact.trim()}
                      >
                        {isAddingMemory ? (
                          <Spinner size="sm" color={backgroundColor} />
                        ) : (
                          <Plus size={16} color={backgroundColor} />
                        )}
                      </Button>
                    </View>
                  </Card.Body>
                </Card>

                {engagement.memories.length === 0 ? (
                  <View className="py-8 items-center gap-2">
                    <Brain size={28} color={mutedColor} />
                    <Text className="text-muted text-sm text-center">
                      {t("engagement.noMemories", { name: companionName })}
                    </Text>
                  </View>
                ) : (
                  engagement.memories.map((memory) => (
                    <Card
                      key={memory._id}
                      variant="secondary"
                      className="rounded-2xl border border-border"
                    >
                      <Card.Body className="flex-row items-start justify-between gap-3">
                        <View className="flex-1 gap-1">
                          <View className="flex-row items-center gap-1.5">
                            <Chip size="sm" variant="secondary">
                              <Chip.Label className="text-foreground">
                                {CATEGORY_LABELS[memory.category]}
                              </Chip.Label>
                            </Chip>
                            <Text className="text-muted text-[11px]">
                              {memory.source === "auto" ? "Auto" : "Added"}
                            </Text>
                          </View>
                          <Text className="text-foreground text-sm leading-5">
                            {memory.fact}
                          </Text>
                        </View>
                        <Button
                          size="sm"
                          variant="ghost"
                          isIconOnly
                          isDisabled={Boolean(deletingMemoryId)}
                          onPress={() => void handleDeleteMemory(memory._id)}
                        >
                          {deletingMemoryId === String(memory._id) ? (
                            <Spinner size="sm" color={mutedColor} />
                          ) : (
                            <Trash2 size={16} color={mutedColor} />
                          )}
                        </Button>
                      </Card.Body>
                    </Card>
                  ))
                )}

                {!isPremium ? (
                  <Card
                    variant="secondary"
                    className="rounded-2xl border border-border"
                  >
                    <Card.Body className="flex-row items-center justify-between gap-3">
                      <Text className="text-muted text-xs flex-1 leading-4">
                        {t("engagement.proMemoryHint")}
                      </Text>
                      <Button size="sm" variant="secondary" onPress={onSubscribe}>
                        <Button.Label className="text-foreground">
                          {t("streak.goPro")}
                        </Button.Label>
                      </Button>
                    </Card.Body>
                  </Card>
                ) : null}
              </Tabs.Content>

              <Tabs.Content value="album" className="gap-3">
                {onOpenCouplePhotoSheet ? (
                  <Button
                    className="bg-foreground"
                    onPress={onOpenCouplePhotoSheet}
                  >
                    <Camera size={16} color={backgroundColor} />
                    <Button.Label className="text-background font-semibold">
                      {t("couplePhoto.albumCta")}
                    </Button.Label>
                  </Button>
                ) : null}

                {couplePhotos.filter((p) => !p.isLocked && p.imageUrl)
                  .length === 0 ? (
                  <View className="py-8 items-center gap-2">
                    <Camera size={28} color={mutedColor} />
                    <Text className="text-muted text-sm text-center">
                      {t("couplePhoto.albumEmpty")}
                    </Text>
                  </View>
                ) : (
                  <View className="flex-row flex-wrap gap-3">
                    {couplePhotos
                      .filter((p) => !p.isLocked && p.imageUrl)
                      .map((photo) => (
                        <View
                          key={photo._id}
                          style={{ width: "48%" }}
                          className="bg-surface border border-border rounded-2xl p-2 gap-1.5"
                        >
                          <View
                            className="w-full rounded-xl overflow-hidden bg-background"
                            style={{ aspectRatio: 3 / 4 }}
                          >
                            <ZoomableImage
                              source={{ uri: photo.imageUrl! }}
                              containerStyle={{ width: "100%", height: "100%" }}
                              style={{
                                width: "100%",
                                height: "100%",
                                borderRadius: 12,
                              }}
                              contentFit="cover"
                            />
                          </View>
                          <Text
                            className="text-foreground text-xs font-semibold px-1"
                            numberOfLines={1}
                          >
                            {photo.sceneTitle}
                          </Text>
                        </View>
                      ))}
                  </View>
                )}
              </Tabs.Content>

              <Tabs.Content value="diary" className="gap-3">
                {!hasTodayDiary ? (
                  <Button
                    className="bg-foreground"
                    onPress={handleGenerateDiary}
                    isDisabled={isGeneratingDiary}
                  >
                    {isGeneratingDiary ? (
                      <Spinner size="sm" color={backgroundColor} />
                    ) : (
                      <BookOpen size={16} color={backgroundColor} />
                    )}
                    <Button.Label className="text-background font-semibold">
                      {t("engagement.writeTodayDiary", { name: companionName })}
                    </Button.Label>
                  </Button>
                ) : null}

                {engagement.diaryEntries.length === 0 ? (
                  <View className="py-8 items-center gap-2">
                    <BookOpen size={28} color={mutedColor} />
                    <Text className="text-muted text-sm text-center">
                      {t("engagement.noDiaryEntries", { name: companionName })}
                    </Text>
                  </View>
                ) : (
                  engagement.diaryEntries.map((entry) => (
                    <Card
                      key={entry._id}
                      variant="secondary"
                      className="rounded-2xl border border-border"
                    >
                      <Card.Body className="gap-2">
                        <View className="flex-row items-center justify-between gap-2">
                          <Text className="text-muted text-xs">
                            {entry.dateKey}
                          </Text>
                          <Chip size="sm" variant="secondary">
                            <Chip.Label className="text-muted">
                              {entry.mood}
                            </Chip.Label>
                          </Chip>
                        </View>
                        <Text className="text-foreground font-semibold text-base">
                          {entry.title}
                        </Text>
                        <Text className="text-foreground/85 text-sm leading-5">
                          {entry.entry}
                        </Text>
                        {entry.isLockedPreview ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onPress={onSubscribe}
                          >
                            <Lock size={14} color={foregroundColor} />
                            <Button.Label className="text-foreground">
                              {t("engagement.unlockDiaryCta")}
                            </Button.Label>
                          </Button>
                        ) : null}
                      </Card.Body>
                    </Card>
                  ))
                )}
              </Tabs.Content>
            </>
          )}
        </BottomSheetScrollView>
      </Tabs>
    </View>
  );
}

export function MemoriesSheet({
  isOpen,
  onClose,
  ...props
}: MemoriesSheetProps) {
  return (
    <CustomBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      snapPoints={["80%", "92%"]}
      scrollBehavior="scrollable"
    >
      <MemoriesSheetBody {...props} />
    </CustomBottomSheet>
  );
}
