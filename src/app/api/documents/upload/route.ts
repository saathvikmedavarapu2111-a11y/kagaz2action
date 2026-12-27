import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { analyzeExtractedDocument } from "@/lib/rules/analyze";
import { SarvamApiError, SarvamConfigError } from "@/lib/sarvam/chat";
import { runSarvamExtract, runSarvamParseText } from "@/lib/sarvam/doc-ai";
import type { DocTypeId } from "@/lib/sarvam/types";
import {
  getUploadedDoc,
  getUploadedDocByHash,
  listUploadedDocs,
  saveUploadedDoc,
  type UploadedDocRecord,
} from "@/lib/uploads/store";

const ALLOWED_TYPES = new Set<DocTypeId>([
  "college-fee-circular",
  "utility-bill",
  "insurance-renewal",
]);

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

const MAX_BYTES = 12 * 1024 * 1024; // 12 MB

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (id) {
    const doc = getUploadedDoc(id);
    if (!doc) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }
    return NextResponse.json(doc, { status: 200 });
  }
  return NextResponse.json({ documents: listUploadedDocs() }, { status: 200 });
}

export async function POST(req: NextRequest) {
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected a multipart file upload." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  const docTypeRaw = String(formData.get("docType") ?? "").trim() as DocTypeId;

  if (!ALLOWED_TYPES.has(docTypeRaw)) {
    return NextResponse.json(
      {
        error:
          "Please select one of the 3 supported document types: college fee circular, electricity bill, or insurance renewal.",
      },
      { status: 400 }
    );
  }

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json(
      { error: "Please choose a PDF, PNG, or JPG document." },
      { status: 400 }
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "File is too large. Please upload a file under 12 MB." },
      { status: 400 }
    );
  }

  const mime = file.type || "application/pdf";
  const extAllowed = /\.(pdf|png|jpe?g|webp)$/i.test(file.name);
  if (!ALLOWED_MIME.has(mime) && !extAllowed) {
    return NextResponse.json(
      { error: "Only PDF, PNG, JPG, or WebP files are supported." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const fileHash = crypto.createHash("sha256").update(buffer).digest("hex");

  // Cache by SHA-256 hash so re-uploading the same document is instant
  const cached = getUploadedDocByHash(fileHash, docTypeRaw);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true }, { status: 200 });
  }

  try {
    const [extracted, parsed] = await Promise.all([
      runSarvamExtract(buffer, file.name, mime, docTypeRaw),
      runSarvamParseText(buffer, file.name, mime),
    ]);

    const analysis = analyzeExtractedDocument(
      docTypeRaw,
      extracted.result,
      extracted.annotations
    );

    const record: UploadedDocRecord = {
      id: `up-${fileHash.slice(0, 12)}-${docTypeRaw}`,
      file_hash: fileHash,
      filename: file.name,
      mime_type: mime,
      size_bytes: file.size,
      doc_type: docTypeRaw,
      extract_job_id: extracted.jobId,
      parse_job_id: parsed.jobId,
      result: extracted.result,
      annotations: extracted.annotations,
      parsed_text: parsed.text,
      analysis,
      uploaded_at: new Date().toISOString(),
    };

    saveUploadedDoc(record);
    return NextResponse.json({ ...record, cached: false }, { status: 200 });
  } catch (err) {
    if (err instanceof SarvamConfigError) {
      return NextResponse.json(
        { error: err.message, missing_env: err.missingEnv },
        { status: 503 }
      );
    }
    const status = err instanceof SarvamApiError ? err.status : 502;
    const message =
      err instanceof Error
        ? err.message
        : "Sarvam Document AI could not process this file. Please retry.";
    return NextResponse.json({ error: message }, { status });
  }
}
