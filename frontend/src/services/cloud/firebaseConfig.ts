export interface LayamFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  apiBaseUrl: string;
  environment: "development" | "production";
}

export function getCloudConfig(): LayamFirebaseConfig | null {
  const env =
    (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env ?? {};
  const projectId = String(env.VITE_FIREBASE_PROJECT_ID || "").trim();
  const apiBaseUrl = String(env.VITE_LAYAM_CLOUD_API_URL || (env.DEV && env.VITE_FIREBASE_EMULATORS === "true" && projectId ? `http://127.0.0.1:5001/${projectId}/us-central1/api` : "")).trim().replace(/\/+$/, "");

  if (!projectId && !apiBaseUrl) {
    return null;
  }

  return {
    apiKey: String(env.VITE_FIREBASE_API_KEY || ""),
    authDomain: String(env.VITE_FIREBASE_AUTH_DOMAIN || ""),
    projectId,
    appId: String(env.VITE_FIREBASE_APP_ID || ""),
    apiBaseUrl,
    environment: env.PROD ? "production" : "development",
  };
}
