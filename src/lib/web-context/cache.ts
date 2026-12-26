import fs from "node:fs";
import path from "node:path";
import type { WebContextResult } from "./types";

const CACHE_DIR = path.join(process.cwd(), ".data");
const CACHE_FILE = path.join(CACHE_DIR, "web-context-cache.json");

type CacheStore = Record<string, WebContextResult>;

function readStore(): CacheStore {
  try {
    if (!fs.existsSync(CACHE_FILE)) return {};
    const raw = fs.readFileSync(CACHE_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as CacheStore) : {};
  } catch {
    return {};
  }
}

export function getCachedWebContext(cacheKey: string): WebContextResult | null {
  const store = readStore();
  const hit = store[cacheKey];
  if (!hit) return null;
  // Never cache setup_required or error responses
  if (hit.status === "setup_required" || hit.status === "error") return null;
  return { ...hit, cached: true };
}

export function setCachedWebContext(
  cacheKey: string,
  result: WebContextResult
): void {
  if (result.status === "setup_required" || result.status === "error") return;
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const store = readStore();
  store[cacheKey] = { ...result, cached: false };
  fs.writeFileSync(CACHE_FILE, JSON.stringify(store, null, 2) + "\n", "utf8");
}
