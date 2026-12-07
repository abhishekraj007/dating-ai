import { View, Pressable } from "react-native";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { Text } from "@/components/ui/text";
import { BottomSheet, Chip, Spinner, useThemeColor } from "heroui-native";
import { CustomBottomSheet } from "@/components/bottom-sheet";
import { RefreshCw } from "lucide-react-native";
import type { ReplySuggestionItem } from "@/hooks/dating/useEngagement";

// Default conversation suggestions when live AI suggestions aren't loaded
export const DEFAULT_SUGGESTIONS = [
  "If you could travel anywhere in the world right now, where would you go and why?",
  "What's the most exciting hobby or activity you've picked up recently?",
  "Share your favorite recipe or dish that you love to cook at home.",
  "Can you recommend a book or movie that left a lasting impression on you?",
  "What song always puts you in a good mood no matter what?",
  "Tell me about your ideal weekend - how would you spend it?",
  "What's a skill you've always wanted to learn but haven't yet?",
  "If you could have dinner with anyone, living or dead, who would it be?",
] as const;

const VIBE_LABELS: Record<ReplySuggestionItem["vibe"], string> = {
  playful: "Playful",
  sweet: "Sweet",
  bold: "Bold",
};

interface SuggestionItemProps {
  suggestion: string;
  vibe?: ReplySuggestionItem["vibe"];
  onPress: () => void;
  isLast?: boolean;
}

function SuggestionItem({
  suggestion,
  vibe,
  onPress,
  isLast,
}: SuggestionItemProps) {
  const borderColor = useThemeColor("border");

  return (
    <Pressable
      onPress={onPress}
      className="gap-2 py-4 active:opacity-70"
      style={
        isLast
          ? undefined
          : { borderBottomWidth: 1, borderBottomColor: borderColor }
      }
    >
      {vibe ? (
        <Chip size="sm" variant="soft" color="accent" className="self-start">
          <Chip.Label>{VIBE_LABELS[vibe]}</Chip.Label>
        </Chip>
      ) : null}
      <Text className="text-foreground leading-6">{suggestion}</Text>
    </Pressable>
  );
}

interface SuggestionsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSuggestion: (suggestion: string) => void;
  liveSuggestions?: Array<ReplySuggestionItem>;
  suggestions?: string[];
  isLoading?: boolean;
  onRefresh?: () => void;
}

export function SuggestionsSheet({
  isOpen,
  onClose,
  onSelectSuggestion,
  liveSuggestions,
  suggestions = [...DEFAULT_SUGGESTIONS],
  isLoading = false,
  onRefresh,
}: SuggestionsSheetProps) {
  const mutedColor = useThemeColor("muted");

  const items: Array<{ vibe?: ReplySuggestionItem["vibe"]; text: string }> =
    liveSuggestions && liveSuggestions.length > 0
      ? liveSuggestions
      : suggestions.map((text) => ({ text }));

  const handleSelectSuggestion = (suggestion: string) => {
    onSelectSuggestion(suggestion);
    onClose();
  };

  return (
    <CustomBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      snapPoints={["62%"]}
      scrollBehavior="scrollable"
    >
      <View className="px-4 pt-5">
        <View className="flex-row items-center justify-between mb-4">
          <View className="w-10" />
          <BottomSheet.Title className="text-center">
            Reply Ideas
          </BottomSheet.Title>
          {onRefresh ? (
            <Pressable
              onPress={onRefresh}
              disabled={isLoading}
              className="w-10 h-10 items-center justify-center active:opacity-70"
            >
              {isLoading ? (
                <Spinner size="sm" />
              ) : (
                <RefreshCw size={20} color={mutedColor} />
              )}
            </Pressable>
          ) : (
            <View className="w-10" />
          )}
        </View>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center px-4 py-12">
          <Spinner size="lg" />
          <Text className="text-muted mt-4">
            Generating reply ideas...
          </Text>
        </View>
      ) : (
        <BottomSheetScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 28, paddingBottom: 20 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {items.map((item, index) => (
            <SuggestionItem
              key={`${item.text.slice(0, 20)}-${index}`}
              suggestion={item.text}
              vibe={item.vibe}
              onPress={() => handleSelectSuggestion(item.text)}
              isLast={index === items.length - 1}
            />
          ))}
        </BottomSheetScrollView>
      )}
    </CustomBottomSheet>
  );
}
