import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { analyzeExtractedDocument } from "@/lib/rules/analyze";
import {
  buildEnglishBriefScript,
  getBulbulLanguageConfig,
  localizeBriefScript,
  synthesizeWithBulbul,
  validateVoiceText,
} from "@/lib/sarvam/bulbul";
import { SarvamApiError, SarvamConfigError } from "@/lib/sarvam/chat";
import type { DocTypeId, SarvamExtractResultEnvelope } from "@/lib/sarvam/types";
import { getUploadedDoc } from "@/lib/uploads/store";

const ALLOWED_DOCS = new Set<DocTypeId>([
  "college-fee-circular",
  "utility-bill",
  "insurance-renewal",
]);

const SCRIPT_CACHE_DIR = path.join(process.cwd(), ".data", "tts-scripts");

function loadDemoEnvelope(docType: DocTypeId): SarvamExtractResultEnvelope | null {
  const filePath = path.join(process.cwd(), "demo-docs", "results", `${docType}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as SarvamExtractResultEnvelope;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    docType?: unknown;
    uploadedDocId?: unknown;
    language?: unknown;
    text?: unknown;
  } | null;

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const lang = getBulbulLanguageConfig(body.language);
  if (!lang) {
    return NextResponse.json(
      {
        error:
          "Unsupported language. Choose one of: en-IN, hi-IN, te-IN, ta-IN, kn-IN.",
      },
      { status: 400 }
    );
  }

  // Optional direct text synthesis (strictly validated)
  let scriptText: string | null = null;
  if (body.text !== undefined) {
    const check = validateVoiceText(body.text);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    scriptText = check.text;
  }

  // Otherwise derive strictly grounded brief from uploaded or demo document
  if (!scriptText) {
    let englishScript = "";
    let sourceCacheTag = "";

    if (typeof body.uploadedDocId === "string" && body.uploadedDocId.trim()) {
      const uploaded = getUploadedDoc(body.uploadedDocId.trim());
      if (!uploaded) {
        return NextResponse.json(
          { error: "Uploaded document was not found." },
          { status: 404 }
        );
      }
      englishScript = buildEnglishBriefScript(uploaded.analysis);
      sourceCacheTag = `up-${uploaded.id}`;
    } else {
      const docType = typeof body.docType === "string" ? (body.docType.trim() as DocTypeId) : null;
      if (!docType || !ALLOWED_DOCS.has(docType)) {
        return NextResponse.json(
          { error: "Invalid or missing document type." },
          { status: 400 }
        );
      }
      const env = loadDemoEnvelope(docType);
      if (!env) {
        return NextResponse.json(
          { error: "Extracted document data not found." },
          { status: 404 }
        );
      }
      const analysis = analyzeExtractedDocument(docType, env.result, env.annotations);
      englishScript = buildEnglishBriefScript(analysis);
      sourceCacheTag = `demo-${docType}`;
    }

    const scriptHash = crypto
      .createHash("sha256")
      .update(`${sourceCacheTag}|${lang.code}|${englishScript}`)
      .digest("hex");
    const scriptCachePath = path.join(SCRIPT_CACHE_DIR, `${scriptHash}.txt`);

    if (lang.code === "en-IN") {
      scriptText = englishScript;
    } else if (fs.existsSync(scriptCachePath)) {
      scriptText = fs.readFileSync(scriptCachePath, "utf8").trim();
    } else {
      try {
        scriptText = await localizeBriefScript(englishScript, lang);
        fs.mkdirSync(SCRIPT_CACHE_DIR, { recursive: true });
        fs.writeFileSync(scriptCachePath, scriptText + "\n", "utf8");
      } catch (err) {
        if (err instanceof SarvamConfigError) {
          return NextResponse.json({ error: err.message }, { status: 503 });
        }
        const status = err instanceof SarvamApiError ? err.status : 502;
        return NextResponse.json(
          {
            error:
              err instanceof Error
                ? err.message
                : `Could not prepare ${lang.label} brief.`,
          },
          { status }
        );
      }
    }
  }

  try {
    const result = await synthesizeWithBulbul(lang, scriptText);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof SarvamConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const status = err instanceof SarvamApiError ? err.status : 502;
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not generate voice brief right now.",
      },
      { status }
    );
  }
}
