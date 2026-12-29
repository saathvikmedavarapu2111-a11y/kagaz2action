import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/store";
import {
  callSarvamChat,
  SarvamApiError,
  SarvamConfigError,
  type SarvamChatMessage,
} from "@/lib/sarvam/chat";
import type { DocTypeId, SarvamExtractResultEnvelope } from "@/lib/sarvam/types";
import { canAccessUploadedDoc, getUploadedDoc } from "@/lib/uploads/store";
import { getCachedWebContext } from "@/lib/web-context/cache";
import { classifyAnswerSources } from "@/lib/web-context/sanitize";
import type { ChatApiResponse, ChatTurn, WebContextResult } from "@/lib/web-context/types";

const ALLOWED_DOCS = new Set<DocTypeId>([
  "college-fee-circular",
  "utility-bill",
  "insurance-renewal",
]);

function loadDocEnvelope(docType: DocTypeId): SarvamExtractResultEnvelope | null {
  const filePath = path.join(process.cwd(), "demo-docs", "results", `${docType}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as SarvamExtractResultEnvelope;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    doc?: string;
    uploadedDocId?: string;
    messages?: ChatTurn[];
    taskState?: {
      anomalySentence?: string;
      nextAction?: string;
    };
  };

  const turns = Array.isArray(body.messages)
    ? body.messages.filter(
        (m) =>
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.trim().length > 0
      )
    : [];

  if (turns.length === 0) {
    return NextResponse.json({ error: "Please enter a question." }, { status: 400 });
  }

  // Path A: User-uploaded document read by Sarvam Document AI (100% Sarvam-only)
  if (typeof body.uploadedDocId === "string" && body.uploadedDocId.trim()) {
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    const userId = verifySessionToken(token)?.id ?? null;

    const uploaded = getUploadedDoc(body.uploadedDocId.trim());
    if (!uploaded) {
      return NextResponse.json(
        { error: "Uploaded document was not found. Please upload it again." },
        { status: 404 }
      );
    }
    if (!canAccessUploadedDoc(uploaded, userId)) {
      return NextResponse.json(
        { error: "Access denied for this document." },
        { status: 403 }
      );
    }

    const uploadedWebContext: WebContextResult | null = getCachedWebContext(
      `up:${uploaded.id}`
    );
    const uploadedWebBlock =
      uploadedWebContext && uploadedWebContext.findings.length > 0
        ? uploadedWebContext.findings.map((f) => ({
            title: f.title,
            url: f.url,
            domain: f.domain,
            source_type: f.source_type,
            summary: f.summary,
            fetched_at_ist: f.fetched_at_ist,
          }))
        : [];

    const systemPrompt = [
      "You are Kagaz, a warm, cozy, practical assistant inside Kagaz2Action powered by Sarvam Document AI and Sarvam 105B.",
      "The user uploaded a real document. Answer strictly from the Sarvam Document AI output below.",
      "STRICT GROUNDING RULES — NEVER BREAK THESE:",
      "1. Answer ONLY from uploaded_document_fields, parsed_document_text, verified_analysis, and web_context_findings below. Do NOT invent deadlines, amounts, names, emails, phone numbers, URLs, or eligibility rules.",
      '2. Always label your source naturally: "From your document: ..." for document facts, "From the official website: ..." (with exact markdown link [domain](url)) for web_context_findings, or "From your document and the official website: ..." when combining both.',
      '3. If the answer is NOT present in uploaded_document_fields, parsed_document_text, or web_context_findings, reply clearly starting with "I could not find this in your document or verified web context." and explain what is missing.',
      "4. Never claim that a payment, submission, email, dispute, or renewal has been completed.",
      "5. Reply in the SAME language/style as the user's latest message: English, Hindi (Devanagari), Hinglish, or Telugu. Keep answers short, warm, clear, and action-oriented (usually 2 to 5 concise lines). End with one practical next step when relevant.",
      "6. Never output internal field keys like signature_present or raw JSON unless the user explicitly asks.",
      "",
      "UPLOADED DOCUMENT CONTEXT (ONLY SOURCE OF TRUTH):",
      JSON.stringify(
        {
          filename: uploaded.filename,
          document_type: uploaded.doc_type,
          uploaded_document_fields: uploaded.result,
          verified_analysis: {
            deadline_status: uploaded.analysis.deadline_status,
            deadline_label: uploaded.analysis.deadline_label,
            amount_label: uploaded.analysis.amount_label,
            anomalies: uploaded.analysis.anomalies.map((a) => a.message),
            next_action: uploaded.analysis.next_action,
            low_confidence_fields: uploaded.analysis.low_confidence_fields,
          },
          parsed_document_text: uploaded.parsed_text || "(No additional text blocks returned; rely strictly on uploaded_document_fields.)",
          web_context_findings: uploadedWebBlock,
          web_conflicts: uploadedWebContext?.conflicts ?? [],
        },
        null,
        2
      ),
    ].join("\n");

    const sarvamMessages: SarvamChatMessage[] = [
      { role: "system", content: systemPrompt },
      ...turns.slice(-8).map((m) => ({
        role: m.role,
        content: m.content.trim().slice(0, 1200),
      })),
    ];

    try {
      const { content, model } = await callSarvamChat({
        messages: sarvamMessages,
        temperature: 0.25,
        maxTokens: 2048,
      });
      const classified = classifyAnswerSources(content);
      const usedUrls = uploadedWebBlock
        .filter((f) => content.includes(f.url) || content.includes(f.domain))
        .map((f) => f.url);
      const payload: ChatApiResponse = {
        reply: content,
        source_kind: classified.unavailable
          ? "unavailable"
          : uploadedWebBlock.length > 0
            ? classified.source_kind
            : "document",
        used_urls: usedUrls,
        conflict_detected: classified.conflict_detected,
        unavailable: classified.unavailable,
        model,
      };
      return NextResponse.json(payload, { status: 200 });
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
          : "Could not reach Sarvam 105B right now. Please retry.";
      return NextResponse.json({ error: message }, { status });
    }
  }

  // Path B: Built-in demo documents (read via Sarvam Document AI)
  const docType = body.doc as DocTypeId | undefined;
  if (!docType || !ALLOWED_DOCS.has(docType)) {
    return NextResponse.json({ error: "Invalid document type." }, { status: 400 });
  }

  const envelope = loadDocEnvelope(docType);
  if (!envelope) {
    return NextResponse.json(
      { error: "Document details are not loaded yet." },
      { status: 404 }
    );
  }

  const webContext: WebContextResult | null = getCachedWebContext(`doc:${docType}`);
  const webSummaryBlock =
    webContext && webContext.findings.length > 0
      ? webContext.findings.map((f) => ({
          title: f.title,
          url: f.url,
          domain: f.domain,
          source_type: f.source_type,
          summary: f.summary,
          fetched_at_ist: f.fetched_at_ist,
        }))
      : [];

  const systemPrompt = [
    "You are Kagaz, a warm, cozy, practical assistant inside Kagaz2Action helping a user finish pending Indian paperwork.",
    "STRICT GROUNDING RULES — NEVER BREAK THESE:",
    "1. Answer ONLY from the JSON data provided below (document_fields, task_state, web_context_findings, web_conflicts). Do NOT use outside memory to invent deadlines, amounts, URLs, emails, phone numbers, eligibility rules, or office addresses.",
    "2. ALWAYS label your source naturally at the start of factual statements:",
    '   - If only from document_fields or task_state: "From your document: ..."',
    '   - If only from web_context_findings: "From the official website: ... (include the exact markdown link [domain](url))"',
    '   - If using both: "From your document and the official website: ..." (with exact markdown link for the web part)',
    '   - If the answer is NOT in document_fields, task_state, or web_context_findings: reply clearly starting with "I could not find this in your document or verified web context." and gently explain what is missing or offer what you CAN help with from this document.',
    "3. Never silently mix document facts and web facts. If web_conflicts is non-empty or sources disagree, show both values and ask the user to confirm before acting.",
    "4. Never claim that a payment, submission, email, dispute, or renewal has been completed.",
    "5. Reply in the SAME language/style as the user's latest message: English, Hindi (Devanagari), Hinglish, or Telugu. Keep answers short, warm, clear, and action-oriented (usually 2 to 5 concise lines). End with one practical next step when relevant.",
    "6. Never output internal variable names like signature_present or JSON unless the user explicitly asks.",
    "",
    "CURRENT CONTEXT (ONLY SOURCE OF TRUTH):",
    JSON.stringify(
      {
        document_type: docType,
        document_fields: envelope.result,
        task_state: body.taskState ?? {},
        web_context_findings: webSummaryBlock,
        web_conflicts: webContext?.conflicts ?? [],
      },
      null,
      2
    ),
  ].join("\n");

  const sarvamMessages: SarvamChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...turns.slice(-8).map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, 1200),
    })),
  ];

  try {
    const { content, model } = await callSarvamChat({
      messages: sarvamMessages,
      temperature: 0.25,
      maxTokens: 2048,
    });

    const classified = classifyAnswerSources(content);
    const usedUrls = webSummaryBlock
      .filter((f) => content.includes(f.url) || content.includes(f.domain))
      .map((f) => f.url);

    const payload: ChatApiResponse = {
      reply: content,
      source_kind: classified.source_kind,
      used_urls: usedUrls,
      conflict_detected: classified.conflict_detected,
      unavailable: classified.unavailable,
      model,
    };
    return NextResponse.json(payload, { status: 200 });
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
        : "Could not reach Sarvam 105B right now. Please retry.";
    return NextResponse.json({ error: message }, { status });
  }
}
