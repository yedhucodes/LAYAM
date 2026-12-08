import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.layam.musicplayer",
  appName: "LAYAM",
  webDir: "dist",
  android: {
    allowMixedContent: true,
    backgroundColor: "#06080f",
  },
};

export default config;
