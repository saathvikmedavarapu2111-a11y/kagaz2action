import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/store";
import {
  canAccessUploadedDoc,
  getUploadedDoc,
  getUploadedFilePath,
} from "@/lib/uploads/store";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing document id." }, { status: 400 });
  }

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const userId = verifySessionToken(token)?.id ?? null;

  const record = getUploadedDoc(id);
  if (!record) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }
  if (!canAccessUploadedDoc(record, userId)) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  const filePath = getUploadedFilePath(record);
  if (!filePath) {
    return NextResponse.json(
      { error: "Uploaded file preview is not available." },
      { status: 404 }
    );
  }

  const bytes = fs.readFileSync(filePath);
  const safeName = record.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": record.mime_type || "application/pdf",
      "Content-Disposition": `inline; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
