import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.example.fleetmapdemo",
  appName: "Fleet Map Demo",
  webDir: "dist",
  server: { androidScheme: "https" },
};

export default config;
