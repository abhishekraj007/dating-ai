import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => ({
  name: "FeelChat",
  slug: "feelchat",
  ...config,
  runtimeVersion: process.env.OTA_RUNTIME_VERSION || config.runtimeVersion,
});
