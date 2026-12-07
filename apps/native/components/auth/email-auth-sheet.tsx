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
  Label,
  Spinner,
  Tabs,
  TextField,
  useThemeColor,
} from "heroui-native";
import { CustomBottomSheet } from "@/components/bottom-sheet";
import { Text } from "@/components/ui/text";
import { useEmailAuth } from "@/lib/betterAuth/oauth";
import { useTranslation } from "@/hooks/use-translation";

interface EmailAuthSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

function EmailAuthSheetBody({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { snapToIndex } = useBottomSheet();
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");
  const borderColor = useThemeColor("border");
  const surfaceColor = useThemeColor("surface");
  const accentForegroundColor = useThemeColor("accent-foreground");
  const { signIn, signUp, isLoading, error, clearError } = useEmailAuth();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const inputStyle = {
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor,
    backgroundColor: surfaceColor,
    color: foregroundColor,
    fontSize: 15,
  };

  const handleModeChange = (value: string) => {
    setMode(value === "signup" ? "signup" : "signin");
    clearError();
  };

  const handleSubmit = async () => {
    if (isLoading) return;
    Keyboard.dismiss();
    try {
      if (mode === "signup") {
        await signUp({ name, email, password });
      } else {
        await signIn({ email, password });
      }
      onClose();
    } catch {
      // Error message is displayed inline from useEmailAuth
    }
  };

  return (
    <View className="flex-1 px-5 pt-5">
      <BottomSheet.Title className="text-center mb-4">
        {t("auth.emailTitle")}
      </BottomSheet.Title>

      <Tabs
        value={mode}
        onValueChange={handleModeChange}
        variant="primary"
        className="mb-4"
      >
        <Tabs.List>
          <Tabs.Indicator />
          <Tabs.Trigger value="signin" className="flex-1">
            <Tabs.Label>{t("auth.signInTab")}</Tabs.Label>
          </Tabs.Trigger>
          <Tabs.Trigger value="signup" className="flex-1">
            <Tabs.Label>{t("auth.signUpTab")}</Tabs.Label>
          </Tabs.Trigger>
        </Tabs.List>
      </Tabs>

      <BottomSheetScrollView
        contentContainerStyle={{ gap: 14, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {mode === "signup" ? (
          <View className="gap-1.5">
            <Label>{t("common.name")}</Label>
            <TextField>
              <BottomSheetTextInput
                accessibilityLabel="Name"
                value={name}
                onChangeText={setName}
                onFocus={() => snapToIndex(1)}
                placeholder={t("auth.namePlaceholder")}
                placeholderTextColor={mutedColor}
                autoCapitalize="words"
                autoCorrect={false}
                style={inputStyle}
              />
            </TextField>
          </View>
        ) : null}

        <View className="gap-1.5">
          <Label>{t("common.email")}</Label>
          <TextField>
            <BottomSheetTextInput
              accessibilityLabel="Email"
              value={email}
              onChangeText={setEmail}
              onFocus={() => snapToIndex(1)}
              placeholder={t("auth.emailPlaceholder")}
              placeholderTextColor={mutedColor}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              style={inputStyle}
            />
          </TextField>
        </View>

        <View className="gap-1.5">
          <Label>{t("common.password")}</Label>
          <TextField>
            <BottomSheetTextInput
              accessibilityLabel="Password"
              value={password}
              onChangeText={setPassword}
              onFocus={() => snapToIndex(1)}
              placeholder={t("auth.passwordPlaceholder")}
              placeholderTextColor={mutedColor}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType={mode === "signup" ? "none" : "password"}
              style={inputStyle}
            />
          </TextField>
          {mode === "signup" ? (
            <Text className="text-muted text-xs">{t("auth.passwordHint")}</Text>
          ) : null}
        </View>

        {error ? (
          <Text className="text-red-500 text-sm" selectable>
            {error}
          </Text>
        ) : null}

        <Button
          size="lg"
          onPress={handleSubmit}
          isDisabled={isLoading}
          className="mt-2 rounded-full"
        >
          {isLoading ? <Spinner size="sm" color={accentForegroundColor} /> : null}
          <Text
            className="font-semibold text-base"
            style={{ color: accentForegroundColor }}
          >
            {mode === "signup"
              ? t("auth.submitSignUp")
              : t("auth.submitSignIn")}
          </Text>
        </Button>
      </BottomSheetScrollView>
    </View>
  );
}

export function EmailAuthSheet({ isOpen, onClose }: EmailAuthSheetProps) {
  return (
    <CustomBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      snapPoints={["72%", "90%"]}
      scrollBehavior="scrollable"
    >
      <EmailAuthSheetBody onClose={onClose} />
    </CustomBottomSheet>
  );
}
