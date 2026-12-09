import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/v2/https";

initializeApp();

const db = getFirestore();
const auth = getAuth();

// Simple in-memory sliding window rate limiter per IP for public endpoints
const rateBucket = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string, limit = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = rateBucket.get(ip);
  if (!entry || entry.resetAt <= now) {
    rateBucket.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

async function verifyBearerUser(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const decoded = await auth.verifyIdToken(token);
    return decoded.uid;
  } catch {
    return null;
  }
}

export const api = onRequest({ cors: true }, async (req, res) => {
  const ip = req.ip || "unknown";
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: "Too many requests" });
    return;
  }

  const path = req.path.replace(/\/+$/, "") || "/";

  if (req.method === "GET" && path === "/health") {
    res.status(200).json({ ok: true, service: "layam-cloud-api", timestamp: Date.now() });
    return;
  }

  if (req.method === "GET" && path === "/config") {
    res.status(200).json({
      features: {
        cloudSync: true,
        remoteRecommendations: true,
        feedbackEnabled: true,
      },
      minSupportedVersion: "1.0.0",
    });
    return;
  }

  if (req.method === "GET" && path === "/app/version") {
    res.status(200).json({
      latestVersion: "1.0.0",
      platforms: ["windows-x64", "android-apk"],
      releaseNotesUrl: "https://github.com/yedhucodes/LAYAM",
    });
    return;
  }

  if (req.method === "POST" && path === "/feedback") {
    const body = (req.body ?? {}) as { message?: unknown; version?: unknown };
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const version = typeof body.version === "string" ? body.version.trim().slice(0, 32) : "1.0.0";
    if (message.length < 5 || message.length > 1000) {
      res.status(400).json({ error: "Feedback message must be 5-1000 characters" });
      return;
    }
    const uid = await verifyBearerUser(req.headers.authorization);
    await db.collection("feedback").add({
      uid: uid ?? "anonymous",
      message,
      version,
      createdAt: FieldValue.serverTimestamp(),
    });
    res.status(201).json({ ok: true });
    return;
  }

  // Authenticated private user sync routes
  const uid = await verifyBearerUser(req.headers.authorization);
  if (!uid) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  if (path === "/user/preferences") {
    const ref = db.collection("users").doc(uid).collection("preferences").doc("default");
    if (req.method === "GET") {
      const snap = await ref.get();
      res.status(200).json({ preferences: snap.exists ? snap.data() : null });
      return;
    }
    if (req.method === "PUT" || req.method === "POST") {
      const body = (req.body ?? {}) as {
        selectedGenres?: unknown;
        autoplayEnabled?: unknown;
      };
      const selectedGenres = Array.isArray(body.selectedGenres)
        ? body.selectedGenres.filter((g): g is string => typeof g === "string").slice(0, 20)
        : [];
      const autoplayEnabled =
        typeof body.autoplayEnabled === "boolean" ? body.autoplayEnabled : true;
      await ref.set(
        {
          selectedGenres,
          autoplayEnabled,
          updatedAt: Date.now(),
        },
        { merge: true }
      );
      res.status(200).json({ ok: true });
      return;
    }
  }

  if (path === "/user/playlists") {
    const col = db.collection("users").doc(uid).collection("playlists");
    if (req.method === "GET") {
      const snap = await col.limit(50).get();
      const playlists = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      res.status(200).json({ playlists });
      return;
    }
    if (req.method === "POST") {
      const body = (req.body ?? {}) as { id?: unknown; name?: unknown; trackIds?: unknown };
      const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
      if (!name) {
        res.status(400).json({ error: "Playlist name required" });
        return;
      }
      const trackIds = Array.isArray(body.trackIds)
        ? body.trackIds.filter((t): t is string => typeof t === "string").slice(0, 500)
        : [];
      const docId =
        typeof body.id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(body.id)
          ? body.id
          : col.doc().id;
      await col.doc(docId).set({
        name,
        trackIds,
        updatedAt: Date.now(),
      });
      res.status(201).json({ ok: true, id: docId });
      return;
    }
  }

  res.status(404).json({ error: "Not found" });
});
