import { View, Text, Pressable, StyleSheet } from "react-native";
import { Image, type ImageProps } from "expo-image";
import { useState } from "react";
import { Avatar, Dialog } from "heroui-native";
import { X, Lock } from "lucide-react-native";
import { PremiumButton } from "@/components/ui/premium-button";
import { usePurchases } from "@/contexts/purchases-context";
import { useConvexAuth } from "convex/react";
import { useRouter } from "expo-router";
import { useTranslation } from "@/hooks/use-translation";
import { CachedAvatarImage } from "@/components/cached-avatar-image";

interface BlurredPremiumImageProps {
  imageUrl: NonNullable<ImageProps["source"]>;
  width: number;
  height: number;
  profileName?: string;
  profileAvatar?: string | null;
  borderRadius?: number;
  mediaType?: "photo" | "video";
  blurRadius?: number;
  onPressUnlock?: () => void;
}

export function BlurredPremiumImage({
  imageUrl,
  width,
  height,
  profileName = "AI",
  profileAvatar,
  borderRadius = 16,
  mediaType = "photo",
  blurRadius = 28,
  onPressUnlock,
}: BlurredPremiumImageProps) {
  const { t } = useTranslation();
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const { presentPaywall } = usePurchases();
  const { isAuthenticated } = useConvexAuth();
  const router = useRouter();
  const imageSource =
    typeof imageUrl === "string" ? { uri: imageUrl } : imageUrl;

  const handleUnlock = () => {
    setShowUnlockModal(false);
    presentPaywall();
  };

  const onPressOverlay = () => {
    // Redirect to login if not authenticated
    if (!isAuthenticated) {
      router.back();
      router.push("/(root)/(auth)");
      return;
    }

    if (onPressUnlock) {
      onPressUnlock();
      return;
    }

    setShowUnlockModal(true);
  };

  return (
    <>
      <Pressable
        onPress={onPressOverlay}
        style={[styles.container, { width, height, borderRadius }]}
      >
        <Image
          source={imageSource}
          style={[styles.image, { width, height, borderRadius }]}
          contentFit="cover"
          blurRadius={blurRadius}
          cachePolicy="memory-disk"
          transition={150}
        />
        <View style={[styles.overlay, { width, height, borderRadius }]}>
          <View style={styles.lockBadge}>
            <Lock size={16} color="#fff" />
          </View>
          <View style={styles.tapLabel}>
            <Text style={styles.tapText}>
              {t(
                mediaType === "video"
                  ? "premium.tapToSeeVideo"
                  : "premium.tapToSeePhoto",
              )}
            </Text>
          </View>
        </View>
      </Pressable>

      <Dialog isOpen={showUnlockModal} onOpenChange={setShowUnlockModal}>
        <Dialog.Portal style={[StyleSheet.absoluteFill, styles.dialogPortal]}>
          <Dialog.Overlay className="bg-black/70" />
          <Dialog.Content className="w-[90%] max-w-[360px] self-center bg-[#1a1a1a] rounded-3xl overflow-hidden p-0">
            <Dialog.Close className="absolute top-4 right-4 z-10 bg-white/90 rounded-full p-2">
              <X size={24} color="#666" />
            </Dialog.Close>

            <Image
              source={imageSource}
              style={styles.modalImage}
              contentFit="cover"
              blurRadius={28}
              cachePolicy="memory-disk"
            />

            <View style={styles.modalBody}>
              <Avatar size="lg" alt={profileName}>
                {profileAvatar ? (
                  <CachedAvatarImage uri={profileAvatar} />
                ) : (
                  <Avatar.Fallback>{profileName[0] ?? "A"}</Avatar.Fallback>
                )}
              </Avatar>

              <Dialog.Title className="text-[22px] font-bold text-white mt-4 text-center">
                {t("premium.getCloser", { name: profileName })}
              </Dialog.Title>
              <Dialog.Description className="text-[15px] text-[#999] text-center mt-2 leading-[22px]">
                {t(
                  mediaType === "video"
                    ? "premium.unlockVideoDescription"
                    : "premium.unlockDescription",
                  { name: profileName },
                )}
              </Dialog.Description>

              <PremiumButton
                label={t("premium.unlockUnlimited")}
                onPress={handleUnlock}
                style={styles.modalPremiumButton}
              />
            </View>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  dialogPortal: {
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  container: {
    overflow: "hidden",
    position: "relative",
    marginBottom: 4,
  },
  image: {
    position: "absolute",
  },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.1)",
  },
  lockBadge: {
    position: "absolute",
    top: 12,
    right: 12,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 20,
    padding: 8,
  },
  tapLabel: {
    backgroundColor: "rgba(255,255,255,0.95)",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  tapText: {
    color: "#000",
    fontWeight: "600",
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalContent: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#1a1a1a",
    borderRadius: 24,
    overflow: "hidden",
  },
  closeButton: {
    position: "absolute",
    top: 16,
    right: 16,
    zIndex: 10,
    backgroundColor: "rgba(255,255,255,0.9)",
    borderRadius: 20,
    padding: 8,
  },
  modalImage: {
    width: "100%",
    height: 280,
  },
  modalBody: {
    padding: 24,
    alignItems: "center",
    marginTop: -50,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: "#fff",
    marginTop: 16,
    textAlign: "center",
  },
  modalDescription: {
    fontSize: 15,
    color: "#999",
    textAlign: "center",
    marginTop: 8,
    lineHeight: 22,
  },
  modalPremiumButton: {
    marginTop: 16,
  },
});
