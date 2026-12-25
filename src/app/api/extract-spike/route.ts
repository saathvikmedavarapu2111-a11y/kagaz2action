import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { buildMockExtractEnvelope } from "@/lib/sarvam/mock-fixtures";
import type { DocTypeId } from "@/lib/sarvam/types";

const ALLOWED_DOCS = new Set<DocTypeId>([
  "college-fee-circular",
  "utility-bill",
  "insurance-renewal",
]);

export async function GET(req: NextRequest) {
  const docParam = req.nextUrl.searchParams.get("doc") as DocTypeId | null;
  const docType: DocTypeId =
    docParam && ALLOWED_DOCS.has(docParam) ? docParam : "college-fee-circular";

  const cachedPath = path.join(
    process.cwd(),
    "demo-docs",
    "results",
    `${docType}.json`
  );
  if (fs.existsSync(cachedPath)) {
    const raw = fs.readFileSync(cachedPath, "utf8");
    return NextResponse.json(JSON.parse(raw), { status: 200 });
  }

  return NextResponse.json(buildMockExtractEnvelope(docType), { status: 200 });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { doc?: string };
  const docType: DocTypeId =
    body.doc && ALLOWED_DOCS.has(body.doc as DocTypeId)
      ? (body.doc as DocTypeId)
      : "college-fee-circular";

  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey || apiKey === "your_sarvam_api_subscription_key_here") {
    return NextResponse.json(buildMockExtractEnvelope(docType), { status: 200 });
  }

  const schemaPath = path.join(
    process.cwd(),
    "schemas",
    `${docType}.schema.json`
  );
  const pdfPath = path.join(process.cwd(), "demo-docs", `${docType}.pdf`);

  const form = new FormData();
  form.append(
    "file",
    new Blob([fs.readFileSync(pdfPath)], { type: "application/pdf" }),
    `${docType}.pdf`
  );
  form.append("schema", fs.readFileSync(schemaPath, "utf8"));
  form.append("output_format", "json");
  form.append("mode", "advanced");

  const submitRes = await fetch("https://api.sarvam.ai/doc-ai/v1/job/extract", {
    method: "POST",
    headers: { "api-subscription-key": apiKey },
    body: form,
  });

  if (!submitRes.ok) {
    return NextResponse.json(
      {
        error: "Sarvam Extract submission failed",
        status: submitRes.status,
      },
      { status: 502 }
    );
  }

  const submitted = (await submitRes.json()) as {
    job_id: string;
    status: string;
  };
  return NextResponse.json(
    { mode: "live", doc_type: docType, job_id: submitted.job_id, status: submitted.status },
    { status: 202 }
  );
}
