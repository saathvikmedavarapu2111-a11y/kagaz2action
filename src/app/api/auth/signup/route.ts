import { NextRequest, NextResponse } from "next/server";
import {
  createUser,
  DuplicateEmailError,
  SESSION_COOKIE,
  signSessionToken,
  validateSignupInput,
} from "@/lib/auth/store";

export async function POST(req: NextRequest) {
  const raw = await req.json().catch(() => null);
  const check = validateSignupInput(raw);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  try {
    const user = createUser(check.data);
    const token = signSessionToken(user);
    const res = NextResponse.json({ user }, { status: 201 });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" && req.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    if (err instanceof DuplicateEmailError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json(
      { error: "Could not create your account right now. Please try again." },
      { status: 500 }
    );
  }
}
