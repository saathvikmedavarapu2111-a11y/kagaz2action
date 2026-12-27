import fs from "node:fs";
import path from "node:path";
import { getSarvamApiKey, SarvamApiError } from "@/lib/sarvam/chat";
import type { DocTypeId, FieldAnnotation } from "@/lib/sarvam/types";

const SARVAM_BASE = "https://api.sarvam.ai";
const TERMINAL_STATES = new Set([
  "completed",
  "partially_completed",
  "failed",
  "rejected",
]);

async function pollJob(apiKey: string, jobId: string, maxAttempts = 36): Promise<string> {
  let status = "pending";
  for (let i = 0; i < maxAttempts; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const res = await fetch(`${SARVAM_BASE}/doc-ai/v1/job/${jobId}/status`, {
      headers: { "api-subscription-key": apiKey },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      throw new SarvamApiError(
        `Sarvam Document AI status check failed (HTTP ${res.status}).`,
        res.status
      );
    }
    const json = (await res.json()) as { status?: string };
    status = json.status ?? "pending";
    if (TERMINAL_STATES.has(status)) return status;
  }
  throw new SarvamApiError(
    "Sarvam Document AI took too long to finish. Please retry.",
    504
  );
}

export async function runSarvamExtract(
  fileBuffer: Buffer,
  filename: string,
  mimeType: string,
  docType: DocTypeId
): Promise<{
  jobId: string;
  result: Record<string, unknown>;
  annotations: Record<string, FieldAnnotation | unknown>;
}> {
  const apiKey = getSarvamApiKey();
  const schemaPath = path.join(process.cwd(), "schemas", `${docType}.schema.json`);
  const schemaStr = fs.readFileSync(schemaPath, "utf8");

  const form = new FormData();
  form.append(
    "file",
    new Blob([new Uint8Array(fileBuffer)], { type: mimeType || "application/pdf" }),
    filename
  );
  form.append("schema", schemaStr);
  form.append("output_format", "json");
  form.append("mode", "advanced");

  const submitRes = await fetch(`${SARVAM_BASE}/doc-ai/v1/job/extract`, {
    method: "POST",
    headers: { "api-subscription-key": apiKey },
    body: form,
    signal: AbortSignal.timeout(30000),
  });

  if (!submitRes.ok) {
    const errText = await submitRes.text().catch(() => "");
    throw new SarvamApiError(
      `Sarvam Document AI Extract failed (HTTP ${submitRes.status})${errText ? `: ${errText.slice(0, 180)}` : ""}`,
      submitRes.status
    );
  }

  const submitted = (await submitRes.json()) as { job_id: string };
  const finalStatus = await pollJob(apiKey, submitted.job_id);
  if (finalStatus !== "completed" && finalStatus !== "partially_completed") {
    throw new SarvamApiError(
      `Sarvam Document AI Extract ended with status: ${finalStatus}.`,
      502
    );
  }

  const resRes = await fetch(
    `${SARVAM_BASE}/doc-ai/v1/job/${submitted.job_id}/results`,
    {
      headers: { "api-subscription-key": apiKey },
      signal: AbortSignal.timeout(20000),
    }
  );
  if (!resRes.ok) {
    throw new SarvamApiError(
      `Sarvam Document AI results fetch failed (HTTP ${resRes.status}).`,
      resRes.status
    );
  }

  const raw = (await resRes.json()) as {
    result?: Record<string, unknown>;
    annotations?: Record<string, FieldAnnotation | unknown>;
  };

  return {
    jobId: submitted.job_id,
    result: raw.result ?? {},
    annotations: raw.annotations ?? {},
  };
}

function collectTextFromParseJson(node: unknown, out: string[]): void {
  if (!node) return;
  if (typeof node === "string") {
    const t = node.trim();
    if (t.length > 0 && t.length < 4000) out.push(t);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectTextFromParseJson(item, out);
    return;
  }
  if (typeof node === "object") {
    const rec = node as Record<string, unknown>;
    for (const key of ["text", "content", "markdown", "html", "value"]) {
      if (typeof rec[key] === "string" && rec[key].trim()) {
        out.push(rec[key].trim());
      }
    }
    for (const key of ["blocks", "pages", "elements", "items", "result", "data"]) {
      if (rec[key]) collectTextFromParseJson(rec[key], out);
    }
  }
}

export async function runSarvamParseText(
  fileBuffer: Buffer,
  filename: string,
  mimeType: string
): Promise<{ jobId: string | null; text: string }> {
  try {
    const apiKey = getSarvamApiKey();
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(fileBuffer)], { type: mimeType || "application/pdf" }),
      filename
    );
    form.append("output_format", "md");

    const submitRes = await fetch(`${SARVAM_BASE}/doc-ai/v1/job/parse`, {
      method: "POST",
      headers: { "api-subscription-key": apiKey },
      body: form,
      signal: AbortSignal.timeout(25000),
    });
    if (!submitRes.ok) return { jobId: null, text: "" };

    const submitted = (await submitRes.json()) as { job_id: string };
    const finalStatus = await pollJob(apiKey, submitted.job_id, 24);
    if (finalStatus !== "completed" && finalStatus !== "partially_completed") {
      return { jobId: submitted.job_id, text: "" };
    }

    const resRes = await fetch(
      `${SARVAM_BASE}/doc-ai/v1/job/${submitted.job_id}/results`,
      {
        headers: { "api-subscription-key": apiKey },
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!resRes.ok) return { jobId: submitted.job_id, text: "" };

    const raw = (await resRes.json()) as unknown;
    const chunks: string[] = [];
    collectTextFromParseJson(raw, chunks);
    const deduped = Array.from(new Set(chunks)).join("\n");
    return {
      jobId: submitted.job_id,
      text: deduped.slice(0, 6000),
    };
  } catch {
    // Parse is supplementary for full-text Q&A; Extract result remains primary
    return { jobId: null, text: "" };
  }
}
