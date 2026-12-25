import fs from "node:fs";
import path from "node:path";
import { buildMockExtractEnvelope } from "../src/lib/sarvam/mock-fixtures";
import type { DocTypeId, SarvamExtractResultEnvelope } from "../src/lib/sarvam/types";

const ROOT = process.cwd();
const RESULTS_DIR = path.join(ROOT, "demo-docs", "results");
const SARVAM_BASE = "https://api.sarvam.ai";

const DOCS: Array<{ id: DocTypeId; pdf: string; schema: string }> = [
  {
    id: "college-fee-circular",
    pdf: "demo-docs/college-fee-circular.pdf",
    schema: "schemas/college-fee-circular.schema.json",
  },
  {
    id: "utility-bill",
    pdf: "demo-docs/utility-bill.pdf",
    schema: "schemas/utility-bill.schema.json",
  },
  {
    id: "insurance-renewal",
    pdf: "demo-docs/insurance-renewal.pdf",
    schema: "schemas/insurance-renewal.schema.json",
  },
];

function loadEnvLocalKey(): string | undefined {
  if (process.env.SARVAM_API_KEY) return process.env.SARVAM_API_KEY.trim();
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return undefined;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^SARVAM_API_KEY=(.+)$/);
    if (match) {
      const val = match[1].trim().replace(/^["']|["']$/g, "");
      if (val && val !== "your_sarvam_api_subscription_key_here") return val;
    }
  }
  return undefined;
}

async function runLiveExtract(
  apiKey: string,
  doc: (typeof DOCS)[number]
): Promise<SarvamExtractResultEnvelope> {
  const pdfPath = path.join(ROOT, doc.pdf);
  const schemaPath = path.join(ROOT, doc.schema);
  const pdfBuffer = fs.readFileSync(pdfPath);
  const schemaStr = fs.readFileSync(schemaPath, "utf8");

  const form = new FormData();
  form.append(
    "file",
    new Blob([pdfBuffer], { type: "application/pdf" }),
    path.basename(pdfPath)
  );
  form.append("schema", schemaStr);
  form.append("output_format", "json");
  form.append("mode", "advanced");

  const submitRes = await fetch(`${SARVAM_BASE}/doc-ai/v1/job/extract`, {
    method: "POST",
    headers: { "api-subscription-key": apiKey },
    body: form,
  });
  if (!submitRes.ok) {
    throw new Error(
      `Submit failed for ${doc.id}: HTTP ${submitRes.status} ${await submitRes.text()}`
    );
  }
  const { job_id } = (await submitRes.json()) as { job_id: string };
  console.log(`[LIVE] Submitted ${doc.id} -> job_id=${job_id}`);

  const terminal = new Set(["completed", "partially_completed", "failed", "rejected"]);
  let status = "pending";
  for (let attempt = 0; attempt < 40; attempt++) {
    await new Promise((r) => setTimeout(r, 2500));
    const statusRes = await fetch(`${SARVAM_BASE}/doc-ai/v1/job/${job_id}/status`, {
      headers: { "api-subscription-key": apiKey },
    });
    if (!statusRes.ok) {
      throw new Error(`Status poll failed: HTTP ${statusRes.status}`);
    }
    const statusJson = (await statusRes.json()) as { status: string };
    status = statusJson.status;
    console.log(`[LIVE] ${doc.id} poll #${attempt + 1}: ${status}`);
    if (terminal.has(status)) break;
  }

  if (status !== "completed" && status !== "partially_completed") {
    throw new Error(`Extract job ${job_id} ended with status=${status}`);
  }

  const resultsRes = await fetch(`${SARVAM_BASE}/doc-ai/v1/job/${job_id}/results`, {
    headers: { "api-subscription-key": apiKey },
  });
  if (!resultsRes.ok) {
    throw new Error(`Results fetch failed: HTTP ${resultsRes.status}`);
  }
  const raw = (await resultsRes.json()) as Record<string, unknown>;

  return {
    mode: "live",
    doc_type: doc.id,
    job_id,
    type: "extract",
    status: status as "completed" | "partially_completed",
    usage: (raw.usage as SarvamExtractResultEnvelope["usage"]) ?? {
      pages_total: 1,
      pages_processed: 1,
      pages_succeeded: 1,
      pages_failed: 0,
    },
    result: (raw.result as Record<string, unknown>) ?? {},
    annotations: (raw.annotations as Record<string, unknown>) ?? {},
    schema_path: doc.schema,
    source_file: doc.pdf,
    fetched_at: new Date().toISOString(),
  };
}

function checkGateAssertions(env: SarvamExtractResultEnvelope): string[] {
  const issues: string[] = [];
  const r = env.result;
  if (env.doc_type === "college-fee-circular") {
    if (r.deadline_date !== "2027-01-10") issues.push(`deadline_date=${String(r.deadline_date)} (expected 2027-01-10)`);
    if (r.total_amount_inr !== 45500) issues.push(`total_amount_inr=${String(r.total_amount_inr)} (expected 45500)`);
    if (r.signature_present !== false) issues.push(`signature_present=${String(r.signature_present)} (expected false)`);
  } else if (env.doc_type === "utility-bill") {
    if (r.due_date !== "2026-12-28") issues.push(`due_date=${String(r.due_date)} (expected 2026-12-28)`);
    if (r.total_amount_inr !== 2650) issues.push(`total_amount_inr=${String(r.total_amount_inr)} (expected 2650)`);
    const items = Array.isArray(r.line_items) ? (r.line_items as Array<{ amount_inr?: number }>) : [];
    const sum = items.reduce((acc, i) => acc + (Number(i.amount_inr) || 0), 0);
    if (sum !== 2400) issues.push(`line_items sum=${sum} (expected 2400 so ₹250 mismatch is detectable)`);
  } else if (env.doc_type === "insurance-renewal") {
    if (r.renewal_due_date !== "2027-01-02") issues.push(`renewal_due_date=${String(r.renewal_due_date)} (expected 2027-01-02)`);
    if (r.premium_amount_inr !== 18450) issues.push(`premium_amount_inr=${String(r.premium_amount_inr)} (expected 18450)`);
    if (r.previous_premium_inr !== 14200) issues.push(`previous_premium_inr=${String(r.previous_premium_inr)} (expected 14200)`);
  }
  return issues;
}

async function main() {
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const apiKey = loadEnvLocalKey();
  const isLive = Boolean(apiKey);

  console.log(
    isLive
      ? "=== Sarvam Doc AI Extract Spike (LIVE MODE) ==="
      : "=== Sarvam Doc AI Extract Spike (MOCK MODE — SARVAM_API_KEY missing in .env.local) ==="
  );

  let anyIssue = false;
  for (const doc of DOCS) {
    const outPath = path.join(RESULTS_DIR, `${doc.id}.json`);
    const envelope = isLive
      ? await runLiveExtract(apiKey!, doc)
      : buildMockExtractEnvelope(doc.id);
    fs.writeFileSync(outPath, JSON.stringify(envelope, null, 2) + "\n", "utf8");
    const issues = checkGateAssertions(envelope);
    if (issues.length > 0) {
      anyIssue = true;
      console.log(`[FAIL] ${doc.id} -> ${issues.join("; ")}`);
    } else {
      console.log(`[PASS] ${doc.id} (${envelope.mode}) -> ${path.relative(ROOT, outPath)}`);
    }
  }

  if (!isLive) {
    console.log(
      "\nNext step to verify LIVE: add SARVAM_API_KEY=... to .env.local and re-run `npm run spike:extract`."
    );
  }
  if (anyIssue) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
