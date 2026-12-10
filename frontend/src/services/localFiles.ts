import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { parseBlob } from "music-metadata";
import type { Track } from "../types/music";

const liveUrls = new Map<string, string>();
let database: Promise<IDBDatabase> | undefined;
function db(): Promise<IDBDatabase> {
  return database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("layam-files", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = undefined; reject(request.error); };
  });
}
async function putFile(id: string, file: Blob): Promise<void> {
  const database = await db();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction("files", "readwrite");
    transaction.objectStore("files").put(file, id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Import cancelled"));
  });
}
async function readFile(id: string): Promise<Blob> {
  if (Capacitor.isNativePlatform()) {
    const result = await Filesystem.readFile({ path: `imports/${id}`, directory: Directory.Data });
    if (result.data instanceof Blob) return result.data;
    const bytes = Uint8Array.from(atob(result.data), (char) => char.charCodeAt(0));
    return new Blob([bytes]);
  }
  const database = await db();
  return new Promise((resolve, reject) => {
    const request = database.transaction("files").objectStore("files").get(id);
    request.onsuccess = () => request.result instanceof Blob ? resolve(request.result) : reject(new Error("Local file is missing. Import it again."));
    request.onerror = () => reject(request.error);
  });
}
export async function resolveLocalFile(uri: string): Promise<string> {
  if (uri.startsWith("blob:")) throw new Error("This older import expired. Import the file again to keep it after restart.");
  if (!uri.startsWith("layam-file:")) return uri;
  const id = uri.slice("layam-file:".length);
  if (!/^[a-zA-Z0-9-]+$/.test(id)) throw new Error("Invalid local file reference");
  const cached = liveUrls.get(id);
  if (cached) return cached;
  const blob = await readFile(id);
  const url = URL.createObjectURL(blob);
  liveUrls.set(id, url);
  return url;
}
export function releaseLocalFiles(): void {
  liveUrls.forEach((url) => URL.revokeObjectURL(url));
  liveUrls.clear();
}
export async function importLocalFile(file: File): Promise<Track> {
  const id = crypto.randomUUID();
  const video = file.type.startsWith("video/") || /\.(mp4|mkv|webm|mov)$/i.test(file.name);
  let metadata;
  try { metadata = await parseBlob(file, { duration: true, skipCovers: true }); } catch { /* Unknown codecs remain visibly unknown. */ }
  if (Capacitor.isNativePlatform()) {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(",")[1]); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file);
    });
    await Filesystem.writeFile({ path: `imports/${id}`, directory: Directory.Data, data: base64, recursive: true });
  } else {
    await putFile(id, file);
    void navigator.storage?.persist?.().catch(() => {});
  }
  const format = metadata?.format;
  const codecs = ["FLAC", "ALAC", "WAV", "DSD", "OGG", "OPUS", "AAC", "MP3"];
  const rawCodec = String(format?.codec || file.name.split(".").pop()).toUpperCase();
  const codec = codecs.find((name) => rawCodec.includes(name)) ?? "Unknown";
  return {
    id: `loc-${id}`, title: metadata?.common.title || file.name.replace(/\.[^.]+$/, ""),
    artist: metadata?.common.artist || "Local Library", album: metadata?.common.album || "Local files",
    durationSec: format?.duration || 0, coverUrl: "/layam-logo.svg", accentColors: ["#f4f4f5", "#a1a1aa", "#52525b"],
    source: "local", sourceUri: `layam-file:${id}`, mediaKind: video ? "video" : "audio",
    quality: {
      codec: codec as Track["quality"]["codec"], sampleRateHz: format?.sampleRate || 0,
      bitDepth: format?.bitsPerSample, bitrateKbps: format?.bitrate ? Math.round(format.bitrate / 1000) : undefined,
      lossless: format?.lossless === true,
    }, liked: false,
  };
}
