import { useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { api } from "@dating-ai/backend";
import type { Id } from "@dating-ai/backend/convex/_generated/dataModel";
import { useAction, useMutation } from "convex/react";
import { useQuery } from "convex-helpers/react/cache";
import { useAppToast } from "@/hooks/use-app-toast";
import { useTranslation } from "@/hooks/use-translation";
import { useCatalogCache } from "./useCatalogCache";

interface UseCouplePhotosOptions {
  companionAvatarUrl?: string | null;
}

export function useCouplePhotos(
  conversationId: string | undefined,
  hookOptions?: UseCouplePhotosOptions,
) {
  const { t } = useTranslation();
  const { showToast } = useAppToast();
  const { catalog: cachedCatalog } = useCatalogCache({ prefetch: true });
  const status = useQuery(
    api.features.ai.couplePhotos.getCouplePhotoStatus,
    conversationId
      ? { conversationId: conversationId as Id<"aiConversations"> }
      : "skip",
  );

  const [isUploadingSelfie, setIsUploadingSelfie] = useState(false);
  const [isGeneratingPhoto, setIsGeneratingPhoto] = useState(false);
  const [unlockingPhotoId, setUnlockingPhotoId] = useState<string | null>(null);

  const generateUploadUrl = useMutation(
    api.features.ai.couplePhotos.generateSelfieUploadUrl,
  );
  const saveUserSelfie = useMutation(
    api.features.ai.couplePhotos.saveUserSelfie,
  );
  const deleteUserSelfieMutation = useMutation(
    api.features.ai.couplePhotos.deleteUserSelfie,
  );
  const generateCouplePhotoAction = useAction(
    api.features.ai.engagementActions.generateCouplePhoto,
  );
  const unlockCouplePhotoMutation = useMutation(
    api.features.ai.couplePhotos.unlockCouplePhoto,
  );

  const pickAndUploadSelfie = async (
    source: "library" | "camera",
    options?: { onPickerDismissed?: () => void },
  ): Promise<boolean> => {
    const permission =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      options?.onPickerDismissed?.();
      showToast({
        message:
          source === "camera"
            ? t("toast.cameraPermission")
            : t("toast.libraryPermission"),
        avatarUrl: hookOptions?.companionAvatarUrl,
        tone: "warning",
      });
      return false;
    }

    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ["images"],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.75,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.75,
          });

    options?.onPickerDismissed?.();

    if (result.canceled || !result.assets[0]) {
      return false;
    }

    setIsUploadingSelfie(true);
    try {
      const uploadUrl = await generateUploadUrl({});
      const fileResponse = await fetch(result.assets[0].uri);
      const blob = await fileResponse.blob();

      const uploadResponse = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          "Content-Type": blob.type || "image/jpeg",
        },
        body: blob,
      });

      if (!uploadResponse.ok) {
        throw new Error("Selfie upload failed");
      }

      const uploaded = (await uploadResponse.json()) as {
        storageId: Id<"_storage">;
      };

      await saveUserSelfie({ storageId: uploaded.storageId });
      return true;
    } finally {
      setIsUploadingSelfie(false);
    }
  };

  const deleteUserSelfie = async () => {
    await deleteUserSelfieMutation({});
  };

  const generateCouplePhoto = async (args: {
    sceneId: string;
    customScene?: string;
    source?: "user" | "invite";
  }) => {
    if (!conversationId) {
      throw new Error("Conversation not found");
    }
    setIsGeneratingPhoto(true);
    try {
      return await generateCouplePhotoAction({
        conversationId: conversationId as Id<"aiConversations">,
        sceneId: args.sceneId,
        customScene: args.customScene,
        source: args.source,
      });
    } finally {
      setIsGeneratingPhoto(false);
    }
  };

  const unlockCouplePhoto = async (photoId: Id<"couplePhotos">) => {
    setUnlockingPhotoId(String(photoId));
    try {
      return await unlockCouplePhotoMutation({ photoId });
    } finally {
      setUnlockingPhotoId(null);
    }
  };

  return {
    couplePhotoStatus: status,
    isLoading: status === undefined,
    hasSelfie: status?.hasSelfie ?? false,
    selfieUrl: status?.selfieUrl ?? null,
    hasFreeFirstPhoto: status?.hasFreeFirstPhoto ?? false,
    hasFreeWeeklyProPhoto: status?.hasFreeWeeklyProPhoto ?? false,
    effectiveCost: status?.effectiveCost ?? 10,
    baseCost: status?.baseCost ?? 10,
    scenes: status?.scenes ?? cachedCatalog?.coupleScenes ?? [],
    couplePhotos: status?.photos ?? [],
    isUploadingSelfie,
    isGeneratingPhoto,
    unlockingPhotoId,
    pickAndUploadSelfie,
    deleteUserSelfie,
    generateCouplePhoto,
    unlockCouplePhoto,
  };
}
