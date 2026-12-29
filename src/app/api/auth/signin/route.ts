import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  signSessionToken,
  verifyCredentials,
} from "@/lib/auth/store";

export async function POST(req: NextRequest) {
  const raw = (await req.json().catch(() => null)) as {
    email?: unknown;
    password?: unknown;
  } | null;

  if (!raw || typeof raw !== "object") {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const user = verifyCredentials(raw.email, raw.password);
  if (!user) {
    return NextResponse.json(
      { error: "Incorrect email or password." },
      { status: 401 }
    );
  }

  const token = signSessionToken(user);
  const res = NextResponse.json({ user }, { status: 200 });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && req.nextUrl.protocol === "https:",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
  return res;
}
