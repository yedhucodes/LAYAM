import { getCloudConfig } from "./firebaseConfig";

export interface CloudHealthResponse {
  ok: boolean;
  offline?: boolean;
  service?: string;
}

export interface CloudAppVersionResponse {
  latestVersion: string;
  platforms: string[];
  releaseNotesUrl?: string;
}

export interface CloudPreferencesPayload {
  selectedGenres: string[];
  autoplayEnabled: boolean;
}

export async function checkCloudHealth(
  baseUrlOverride?: string
): Promise<CloudHealthResponse> {
  const baseUrl = baseUrlOverride ?? getCloudConfig()?.apiBaseUrl;
  if (!baseUrl) {
    return { ok: false, offline: true };
  }
  try {
    const resp = await fetch(`${baseUrl}/health`);
    if (!resp.ok) return { ok: false };
    return (await resp.json()) as CloudHealthResponse;
  } catch {
    return { ok: false, offline: true };
  }
}

export async function fetchCloudAppVersion(
  baseUrlOverride?: string
): Promise<CloudAppVersionResponse | null> {
  const baseUrl = baseUrlOverride ?? getCloudConfig()?.apiBaseUrl;
  if (!baseUrl) return null;
  try {
    const resp = await fetch(`${baseUrl}/app/version`);
    return resp.ok ? ((await resp.json()) as CloudAppVersionResponse) : null;
  } catch {
    return null;
  }
}

export async function submitCloudFeedback(
  message: string,
  version: string,
  idToken?: string | null,
  baseUrlOverride?: string
): Promise<{ ok: boolean; error?: string }> {
  const clean = message.trim();
  if (clean.length < 5 || clean.length > 1000) {
    return { ok: false, error: "Feedback must be between 5 and 1000 characters." };
  }
  const baseUrl = baseUrlOverride ?? getCloudConfig()?.apiBaseUrl;
  if (!baseUrl) {
    return { ok: false, error: "Cloud API not configured (offline mode)." };
  }
  try {
    const resp = await fetch(`${baseUrl}/feedback`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({ message: clean, version }),
    });
    return resp.ok ? { ok: true } : { ok: false, error: `HTTP ${resp.status}` };
  } catch {
    return { ok: false, error: "Network unavailable" };
  }
}

export async function syncCloudPreferences(
  prefs: CloudPreferencesPayload,
  idToken: string,
  baseUrlOverride?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!idToken) return { ok: false, error: "Authentication required" };
  const baseUrl = baseUrlOverride ?? getCloudConfig()?.apiBaseUrl;
  if (!baseUrl) return { ok: false, error: "Cloud API not configured" };

  try {
    const resp = await fetch(`${baseUrl}/user/preferences`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(prefs),
    });
    return resp.ok ? { ok: true } : { ok: false, error: `HTTP ${resp.status}` };
  } catch {
    return { ok: false, error: "Network unavailable" };
  }
}
