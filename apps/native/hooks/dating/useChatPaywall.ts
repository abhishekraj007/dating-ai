import { useEffect, useState } from "react";
import { usePurchases } from "@/contexts/purchases-context";
import { useAppToast } from "@/hooks/use-app-toast";
import { useTranslation } from "@/hooks/use-translation";
import { useOnboardingStore } from "@/stores/onboarding-store";
import type { ChatPaywallReason } from "@/components/dating/chat-paywall-sheet";

const ONBOARDING_PAYWALL_DELAY_MS = 500;

interface UseChatPaywallOptions {
  isPremium: boolean;
  isReady: boolean;
  companionAvatarUrl?: string | null;
  onOpenBuyCredits: () => void;
}

/**
 * Owns the Pro-first conversion surfaces inside a chat: the one-time
 * onboarding paywall and the wall shown when a free user runs out.
 */
export function useChatPaywall({
  isPremium,
  isReady,
  companionAvatarUrl,
  onOpenBuyCredits,
}: UseChatPaywallOptions) {
  const { t } = useTranslation();
  const { showToast } = useAppToast();
  const { presentPaywall } = usePurchases();
  const pendingOnboardingPaywall = useOnboardingStore(
    (state) => state.pendingOnboardingPaywall,
  );
  const setPendingOnboardingPaywall = useOnboardingStore(
    (state) => state.setPendingOnboardingPaywall,
  );
  const [isOnboardingPaywallOpen, setIsOnboardingPaywallOpen] =
    useState(false);
  const [reason, setReason] = useState<ChatPaywallReason | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);

  useEffect(() => {
    if (!pendingOnboardingPaywall || !isReady) {
      return;
    }

    setPendingOnboardingPaywall(false);

    if (isPremium) {
      return;
    }

    const timer = setTimeout(
      () => setIsOnboardingPaywallOpen(true),
      ONBOARDING_PAYWALL_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [isPremium, isReady, pendingOnboardingPaywall, setPendingOnboardingPaywall]);

  const openConversionWall = (nextReason: ChatPaywallReason) => {
    if (isPremium) {
      onOpenBuyCredits();
      return;
    }
    setReason(nextReason);
  };

  const closeOnboardingPaywall = () => setIsOnboardingPaywallOpen(false);
  const closeChatPaywall = () => setReason(null);

  const unlockPro = async () => {
    if (isUnlocking) return;
    setIsUnlocking(true);
    try {
      const outcome = await presentPaywall();
      if (outcome === "purchased" || outcome === "restored") {
        setIsOnboardingPaywallOpen(false);
        setReason(null);
        showToast({
          message: t("premium.welcomePro"),
          avatarUrl: companionAvatarUrl,
          tone: "success",
        });
      }
    } finally {
      setIsUnlocking(false);
    }
  };

  const buyCreditsInstead = () => {
    setReason(null);
    onOpenBuyCredits();
  };

  return {
    isOnboardingPaywallOpen,
    closeOnboardingPaywall,
    chatPaywallReason: reason,
    openConversionWall,
    closeChatPaywall,
    isUnlocking,
    unlockPro,
    buyCreditsInstead,
  };
}
