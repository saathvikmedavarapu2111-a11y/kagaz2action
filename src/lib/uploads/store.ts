import fs from "node:fs";
import path from "node:path";
import type { DocumentAnalysis } from "@/lib/rules/analyze";
import type { DocTypeId, FieldAnnotation } from "@/lib/sarvam/types";

const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_FILE = path.join(DATA_DIR, "uploaded-docs.json");

export interface UploadedDocRecord {
  id: string;
  file_hash: string;
  filename: string;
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

export function getUploadedDoc(id: string): UploadedDocRecord | null {
  const store = readStore();
  return store[id] ?? null;
}

export function getUploadedDocByHash(
  fileHash: string,
  docType: DocTypeId
): UploadedDocRecord | null {
  const store = readStore();
  for (const rec of Object.values(store)) {
    if (rec.file_hash === fileHash && rec.doc_type === docType) {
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

export function listUploadedDocs(): UploadedDocRecord[] {
  const store = readStore();
  return Object.values(store).sort((a, b) =>
    b.uploaded_at.localeCompare(a.uploaded_at)
  );
}
