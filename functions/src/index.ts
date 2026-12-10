import { createHash } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/v2/https";
import { InputError, object, playlist, preferences, snapshot, text } from "./schema";

initializeApp();
const db = getFirestore();
const auth = getAuth();
const origins = (process.env.LAYAM_ALLOWED_ORIGINS || "http://tauri.localhost,https://tauri.localhost,tauri://localhost,https://localhost").split(",").map((s) => s.trim());
if (process.env.FUNCTIONS_EMULATOR === "true") origins.push("http://localhost:1420", "http://127.0.0.1:1420");

async function rateLimit(ip: string): Promise<boolean> {
  const minute = Math.floor(Date.now() / 60_000);
  const id = createHash("sha256").update(`${ip}:${minute}`).digest("hex");
  const ref = db.collection("_rateLimits").doc(id);
  return db.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    const count = Number(doc.data()?.count || 0);
    if (count >= 60) return false;
    tx.set(ref, { count: count + 1, expireAt: Timestamp.fromMillis((minute + 2) * 60_000) });
    return true;
  });
}

export const api = onRequest({ cors: origins, region: process.env.LAYAM_REGION || "us-central1", maxInstances: 10, timeoutSeconds: 60 }, async (req, res) => {
  try {
    const path = req.path.replace(/\/+$/, "") || "/";
    if (req.method === "GET" && path === "/health") {
      res.status(200).json({ ok: true, service: "layam-cloud-api" }); return;
    }
    if (Buffer.byteLength(JSON.stringify(req.body ?? {})) > 700_000) { res.status(413).json({ error: "Request too large" }); return; }
    if (!await rateLimit(req.ip || "unknown")) { res.set("Retry-After", "60").status(429).json({ error: "Too many requests" }); return; }
    if (req.method === "GET" && path === "/config") {
      res.json({ features: { cloudSync: true, remoteRecommendations: false, feedbackEnabled: true }, minSupportedVersion: "1.0.0" }); return;
    }
    if (req.method === "GET" && path === "/app/version") {
      res.json({ latestVersion: "1.0.0", platforms: ["windows-x64", "android-apk", "web"], releaseNotesUrl: "https://github.com/yedhucodes/LAYAM" }); return;
    }
    let uid: string | null = null;
    if (req.headers.authorization) {
      const token = req.headers.authorization.match(/^Bearer (.+)$/)?.[1];
      try { uid = token ? (await auth.verifyIdToken(token, true)).uid : null; } catch { /* reject below */ }
      if (!uid) { res.status(401).json({ error: "Invalid session" }); return; }
    }
    if (req.method === "POST" && path === "/feedback") {
      const body = object(req.body);
      const message = text(body.message, 1000);
      if (message.length < 5) throw new InputError("Feedback must be 5-1000 characters");
      const version = text(body.version, 32);
      await db.collection("feedback").add({ ...(uid ? { uid } : {}), message, version, createdAt: FieldValue.serverTimestamp() });
      res.status(201).json({ ok: true }); return;
    }
    if (!uid) { res.status(401).json({ error: "Authentication required" }); return; }
    const user = db.collection("users").doc(uid);
    if (path === "/user/state") {
      const ref = user.collection("sync").doc("state");
      if (req.method === "GET") {
        const doc = await ref.get();
        if (doc.exists) { res.json(doc.data()); return; }
        const [prefs, lists] = await Promise.all([user.collection("preferences").doc("default").get(), user.collection("playlists").limit(50).get()]);
        const legacy = prefs.data();
        res.json({ revision: 0, snapshot: null, legacy: { preferences: legacy ? preferences(legacy) : null, playlists: lists.docs.map((d) => ({ ...d.data(), id: d.id })) } }); return;
      }
      if (req.method === "PUT") {
        const body = object(req.body);
        const data = snapshot(body.snapshot);
        const operationId = text(body.operationId, 128);
        if (typeof body.baseRevision !== "number" || !Number.isSafeInteger(body.baseRevision) || body.baseRevision < 0) throw new InputError("Invalid revision");
        const result = await db.runTransaction(async (tx) => {
          const doc = await tx.get(ref); const previous = doc.data();
          if (previous?.operationId === operationId) return { status: 200, data: previous };
          const revision = Number(previous?.revision || 0);
          if (revision !== body.baseRevision) return { status: 409, data: previous || { revision: 0 } };
          const next = { revision: revision + 1, operationId, snapshot: data, updatedAt: Date.now() };
          tx.set(ref, next); return { status: 200, data: next };
        });
        res.status(result.status).json(result.data); return;
      }
    }
    if (path === "/user/preferences") {
      const ref = user.collection("preferences").doc("default");
      if (req.method === "GET") { const doc = await ref.get(); res.json({ preferences: doc.exists ? preferences(doc.data()) : null }); return; }
      if (req.method === "PUT" || req.method === "POST") {
        await ref.set({ ...preferences(req.body), updatedAt: FieldValue.serverTimestamp() }); res.json({ ok: true }); return;
      }
    }
    if (path === "/user/playlists") {
      const col = user.collection("playlists");
      if (req.method === "GET") {
        const after = typeof req.query.after === "string" ? req.query.after : "";
        let query = col.orderBy("__name__").limit(50);
        if (after) query = query.startAfter(text(after, 128));
        const docs = (await query.get()).docs;
        res.json({ playlists: docs.map((d) => ({ ...d.data(), id: d.id })), nextCursor: docs.length === 50 ? docs[49].id : null }); return;
      }
      if (req.method === "POST" || req.method === "PUT") {
        const body = object(req.body);
        const data = playlist({ ...body, id: body.id || col.doc().id });
        await col.doc(data.id).set({ ...data, updatedAt: FieldValue.serverTimestamp() }); res.status(201).json({ ok: true, id: data.id }); return;
      }
      if (req.method === "DELETE") {
        const id = text(req.query.id, 128);
        if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new InputError("Invalid playlist ID");
        await col.doc(id).delete(); res.json({ ok: true }); return;
      }
    }
    res.status(404).json({ error: "Not found" });
  } catch (error) {
    if (error instanceof InputError) { res.status(400).json({ error: error.message }); return; }
    console.error("Cloud API request failed", error instanceof Error ? error.message : "Unknown failure");
    res.status(500).json({ error: "Service temporarily unavailable" });
  }
});
