import fs from "node:fs";
import path from "node:path";
import type { DocumentAnalysis } from "@/lib/rules/analyze";
import type { DocTypeId, FieldAnnotation } from "@/lib/sarvam/types";

const DATA_DIR = path.join(process.cwd(), ".data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const STORE_FILE = path.join(DATA_DIR, "uploaded-docs.json");

export interface UploadedDocRecord {
  id: string;
  owner_id: string | null;
  file_hash: string;
  filename: string;
  stored_file?: string;
  mime_type: string;
  size_bytes: number;
  doc_type: DocTypeId;
  extract_job_id: string;
  parse_job_id: string | null;
  result: Record<string, unknown>;
  annotations: Record<string, FieldAnnotation | unknown>;
  parsed_text: string;
  analysis: DocumentAnalysis;
  uploaded_at: string;
}

type StoreShape = Record<string, UploadedDocRecord>;

function readStore(): StoreShape {
  try {
    if (!fs.existsSync(STORE_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(STORE_FILE, "utf8")) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as StoreShape) : {};
  } catch {
    return {};
  }
}

function writeStore(store: StoreShape): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2) + "\n", "utf8");
}

function safeExt(filename: string, mimeType?: string): string {
  const ext = path.extname(filename).toLowerCase();
  if ([".pdf", ".png", ".jpg", ".jpeg", ".webp"].includes(ext)) return ext;
  if (mimeType === "image/png") return ".png";
  if (mimeType === "image/jpeg" || mimeType === "image/jpg") return ".jpg";
  if (mimeType === "image/webp") return ".webp";
  return ".pdf";
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "");
}

export function canAccessUploadedDoc(
  record: UploadedDocRecord,
  userId: string | null
): boolean {
  const owner = record.owner_id ?? null;
  // Guest (signed-out) uploads are only accessible while signed out — never exposed to signed-in accounts
  if (owner === null) return userId === null;
  return userId !== null && owner === userId;
}

export function saveUploadedFileBytes(
  id: string,
  filename: string,
  buffer: Buffer,
  mimeType?: string
): string {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const storedName = `${sanitizeId(id)}${safeExt(filename, mimeType)}`;
  const dest = path.join(UPLOADS_DIR, storedName);
  fs.writeFileSync(dest, buffer);
  return storedName;
}

export function getUploadedFilePath(record: UploadedDocRecord): string | null {
  if (!record.stored_file) return null;
  const base = path.basename(record.stored_file);
  const full = path.resolve(UPLOADS_DIR, base);
  if (!full.startsWith(path.resolve(UPLOADS_DIR) + path.sep)) return null;
  if (!fs.existsSync(full)) return null;
  return full;
}

export function getUploadedDoc(
  id: string,
  ownerId?: string | null
): UploadedDocRecord | null {
  const store = readStore();
  const rec = store[id];
  if (!rec) return null;
  if (ownerId !== undefined && !canAccessUploadedDoc(rec, ownerId)) {
    return null;
  }
  return rec;
}

export function getUploadedDocByHash(
  fileHash: string,
  docType: DocTypeId,
  ownerId: string | null
): UploadedDocRecord | null {
  const store = readStore();
  for (const rec of Object.values(store)) {
    const recOwner = rec.owner_id ?? null;
    if (
      rec.file_hash === fileHash &&
      rec.doc_type === docType &&
      recOwner === ownerId
    ) {
      return rec;
    }
  }
  return null;
}

export function saveUploadedDoc(record: UploadedDocRecord): void {
  const store = readStore();
  store[record.id] = record;
  writeStore(store);
}

export function listUploadedDocs(ownerId: string | null): UploadedDocRecord[] {
  // Signed-out visitors never receive other users' or global server-stored uploads
  if (ownerId === null) return [];
  const store = readStore();
  return Object.values(store)
    .filter((rec) => (rec.owner_id ?? null) === ownerId)
    .sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at));
}

export function deleteUploadedDoc(id: string, ownerId: string | null): boolean {
  const store = readStore();
  const rec = store[id];
  if (!rec || !canAccessUploadedDoc(rec, ownerId)) return false;

  const filePath = getUploadedFilePath(rec);
  if (filePath) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // ignore missing file
    }
  }
  delete store[id];
  writeStore(store);
  return true;
}
