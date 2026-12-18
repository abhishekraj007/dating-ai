/**
 * Web checkout is disabled; users are directed to the FeelChat iPhone app
 * for credits and subscription purchases.
 */
export const DISABLE_WEB_PAYMENT = true;

/**
 * Web sign-in and sign-up are disabled; every entry point shows the
 * "download the iPhone app" modal instead.
 */
export const DISABLE_WEB_LOGIN = true;

export type DownloadAppReason = "credits" | "premium" | "login";

export function getDownloadAppCopy(reason: DownloadAppReason) {
  if (reason === "premium") {
    return {
      badge: "Premium",
      title: "Get premium on the App Store",
      description:
        "Subscriptions and premium access are managed in the FeelChat iPhone app. Download it from the App Store to unlock photos, videos, and full chat features.",
    };
  }

  if (reason === "login") {
    return {
      badge: "iPhone App",
      title: "Download FeelChat on iPhone",
      description:
        "Chatting, private photos, and your account are available in the FeelChat iPhone app. Download it from the App Store to get started.",
    };
  }

  return {
    badge: "Credits",
    title: "Get credits on the App Store",
    description:
      "Web payments are not available yet. Download the FeelChat iPhone app from the App Store to buy credits and keep chatting without interruption.",
  };
}
