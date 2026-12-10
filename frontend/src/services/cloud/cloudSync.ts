import { getFirebaseAuth, observeSession } from "./firebaseAuth";
import { recordDiagnostic } from "../diagnosticLog";
import { getCloudConfig } from "./firebaseConfig";
import { usePlayerStore } from "../../store/playerStore";
import { applySnapshot, collectSnapshot, recoverConflict, type PendingSync, type SyncDocument, type SyncSnapshot } from "./syncModel";

const read = <T>(key: string): T | null => {
  const value = localStorage.getItem(key);
  return value ? JSON.parse(value) as T : null;
};
const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

export function startCloudSync(): () => void {
  let stopAccount = () => {};
  let lastUid: string | null = null;
  let sequence = 0;
  const status = (cloudSyncStatus: string) => usePlayerStore.setState({ cloudSyncStatus });
  // SDK sessions are authoritative; persisted placeholder sessions are never trusted.
  usePlayerStore.setState({ authUser: null, authToken: null });
  try {
    const stopAuth = observeSession((user) => {
      usePlayerStore.setState({ authUser: user ? { id: user.uid, name: user.displayName || user.email?.split("@")[0] || "Listener", email: user.email || "" } : null, authToken: null });
      if (user?.uid === lastUid) return;
      stopAccount();
      const run = ++sequence;
      const alive = () => run === sequence;
      try {
        const previousAccount = read<string>("layam-active-account");
        if (!lastUid && user && !previousAccount) {
          write("layam-guest-library", collectSnapshot(usePlayerStore.getState()));
        }
        if ((lastUid && lastUid !== user?.uid) ||
          (!lastUid && previousAccount && previousAccount !== user?.uid)) {
          const guest = read<SyncSnapshot>("layam-guest-library");
          usePlayerStore.setState(applySnapshot(usePlayerStore.getState(), guest ?? {
            preferences: { selectedGenres: ["pop", "lofi"], autoplayEnabled: true },
            tracks: [], playlists: [],
          }));
        }
        lastUid = user?.uid ?? null;
        if (user) write("layam-active-account", user.uid);
        else localStorage.removeItem("layam-active-account");
        if (!user) {
          const guest = read<SyncSnapshot>("layam-guest-library");
          if (guest) usePlayerStore.setState(applySnapshot(usePlayerStore.getState(), guest));
          status("Local only"); return;
        }
        const uid = user.uid;
        const cacheKey = `layam-cloud-cache:${uid}`;
        const outboxKey = `layam-cloud-outbox:${uid}`;
        let cached = read<SyncDocument>(cacheKey);
        let pending = read<PendingSync>(outboxKey);
        let revision = cached?.revision ?? 0;
        let applying = false;
        let busy = false;
        let retryDelay = 1000;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const controller = new AbortController();
        const apply = (data: SyncSnapshot) => {
          applying = true;
          usePlayerStore.setState(applySnapshot(usePlayerStore.getState(), data));
          applying = false;
        };
        if (pending?.snapshot || cached?.snapshot) apply((pending?.snapshot || cached?.snapshot)!);
        else if (!read<SyncSnapshot>("layam-guest-library")) write("layam-guest-library", collectSnapshot(usePlayerStore.getState()));
        let last = JSON.stringify(collectSnapshot(usePlayerStore.getState()));
        const base = getCloudConfig()?.apiBaseUrl;
        if (!base) {
          const profileKey = `layam-local-profile:${uid}`;
          const saved = read<SyncSnapshot>(profileKey);
          if (saved) apply(saved);
          else write(profileKey, collectSnapshot(usePlayerStore.getState()));
          last = JSON.stringify(collectSnapshot(usePlayerStore.getState()));
          const unsubscribe = usePlayerStore.subscribe((state, previous) => {
            if (!alive() || applying || (state.tracks === previous.tracks &&
              state.playlists === previous.playlists && state.selectedGenres === previous.selectedGenres &&
              state.autoplayEnabled === previous.autoplayEnabled)) return;
            const data = collectSnapshot(state);
            const serialized = JSON.stringify(data);
            if (serialized === last) return;
            try { write(profileKey, data); last = serialized; }
            catch { status("Device storage is full. Account changes could not be saved."); }
          });
          stopAccount = unsubscribe;
          status("Account library saved on this device. Cloud sync is not set up.");
          return;
        }
        const request = async (payload?: PendingSync): Promise<{ code: number; doc: SyncDocument }> => {
          const token = await user.getIdToken();
          const response = await fetch(`${base}/user/state`, {
            method: payload ? "PUT" : "GET",
            headers: { Authorization: `Bearer ${token}`, ...(payload ? { "Content-Type": "application/json" } : {}) },
            body: payload ? JSON.stringify(payload) : undefined,
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
          });
          if (!response.ok && response.status !== 409) {
            const data = await response.json().catch(() => ({})) as { error?: string };
            throw new Error(data.error || `Cloud HTTP ${response.status}`);
          }
          return { code: response.status, doc: await response.json() as SyncDocument };
        };
        const enqueue = (data: SyncSnapshot) => {
          pending = { baseRevision: revision, operationId: crypto.randomUUID(), snapshot: data };
          write(outboxKey, pending);
        };
        const schedule = (delay: number) => { clearTimeout(timer); timer = setTimeout(() => void flush(), delay); };
        const flush = async () => {
          if (!alive() || busy) return;
          busy = true;
          try {
            status(pending ? "Syncing changes…" : "Checking cloud…");
            const sending = pending;
            const { code, doc } = await request(sending ?? undefined);
            if (!alive()) return;
            if (code === 409 && doc.snapshot) {
              // Keep a complete local recovery copy before merging concurrent edits.
              write(`layam-cloud-recovery:${uid}`, sending);
              revision = doc.revision;
              const recovered = recoverConflict(doc.snapshot, pending!.snapshot, crypto.randomUUID().slice(0, 8));
              apply(recovered); last = JSON.stringify(collectSnapshot(usePlayerStore.getState()));
              enqueue(recovered); status("Concurrent edits recovered as playlist copies");
            } else {
              const hadCache = Boolean(cached?.snapshot);
              revision = doc.revision;
              cached = doc;
              write(cacheKey, doc);
              if (sending && pending?.operationId === sending.operationId) {
                pending = null; localStorage.removeItem(outboxKey);
              } else if (pending) {
                pending.baseRevision = revision; write(outboxKey, pending);
              }
              if (!pending && doc.snapshot) {
                const local = collectSnapshot(usePlayerStore.getState());
                if (!hadCache && (local.tracks.length || local.playlists.length)) {
                  const recovered = recoverConflict(doc.snapshot, local, crypto.randomUUID().slice(0, 8));
                  write(`layam-cloud-recovery:${uid}`, { snapshot: local });
                  apply(recovered);
                  enqueue(recovered);
                } else apply(doc.snapshot);
                last = JSON.stringify(collectSnapshot(usePlayerStore.getState()));
              }
              if (!doc.snapshot && !pending) {
                const local = collectSnapshot(usePlayerStore.getState());
                if (local.tracks.length || local.playlists.length) enqueue(local);
              }
              status(pending ? "Changes waiting to sync" : "Up to date");
            }
            retryDelay = 1000;
            schedule(pending ? 300 : 30000);
          } catch (error) {
            if (!alive()) return;
            recordDiagnostic("cloud sync", error instanceof Error ? error.message : "Cloud request failed", {
              retrySeconds: Math.round(retryDelay / 1000),
            });
            status(`${error instanceof Error ? error.message : "Cloud unavailable"}. Changes kept on this device.`);
            schedule(retryDelay); retryDelay = Math.min(retryDelay * 2, 60000);
          } finally { busy = false; }
        };
        const unsubscribe = usePlayerStore.subscribe((state, previous) => {
          if (!alive() || applying) return;
          if (state.tracks === previous.tracks && state.playlists === previous.playlists &&
            state.selectedGenres === previous.selectedGenres && state.autoplayEnabled === previous.autoplayEnabled) return;
          const data = collectSnapshot(state); const serialized = JSON.stringify(data);
          if (serialized === last) return;
          last = serialized;
          try { enqueue(data); status("Changes waiting to sync"); schedule(700); }
          catch { status("Device storage is full. Cloud changes could not be queued."); }
        });
        const reconnect = () => schedule(0);
        window.addEventListener("online", reconnect);
        stopAccount = () => { unsubscribe(); clearTimeout(timer); controller.abort(); window.removeEventListener("online", reconnect); };
        void flush();
      } catch {
        status("Cloud cache could not be read. Local library preserved.");
      }
    });
    return () => { ++sequence; stopAccount(); stopAuth(); };
  } catch {
    status("Cloud accounts not configured — local playback available");
    return () => {};
  }
}

export function downloadSyncRecovery(): void {
  const uid = getFirebaseAuth().currentUser?.uid;
  if (!uid) return;
  const value = localStorage.getItem(`layam-cloud-recovery:${uid}`);
  if (!value) throw new Error("No conflict recovery copy is available.");
  const url = URL.createObjectURL(new Blob([value], { type: "application/json" }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = "layam-sync-recovery.json";
  anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
