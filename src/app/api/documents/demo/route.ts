import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import type { DocTypeId } from "@/lib/sarvam/types";

const ALLOWED_DOCS = new Set<DocTypeId>([
  "college-fee-circular",
  "utility-bill",
  "insurance-renewal",
]);

export async function GET(req: NextRequest) {
  const docParam = req.nextUrl.searchParams.get("doc") as DocTypeId | null;
  if (!docParam || !ALLOWED_DOCS.has(docParam)) {
    return NextResponse.json(
      { error: "Invalid or unsupported demo document." },
      { status: 400 }
    );
  }

  const cachedPath = path.join(
    process.cwd(),
    "demo-docs",
    "results",
    `${docParam}.json`
  );
  if (!fs.existsSync(cachedPath)) {
    return NextResponse.json(
      { error: "Demo document data is not available." },
      { status: 404 }
    );
  }

  try {
    const raw = fs.readFileSync(cachedPath, "utf8");
    return NextResponse.json(JSON.parse(raw), { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Could not read demo document data." },
      { status: 500 }
    );
  }
}
