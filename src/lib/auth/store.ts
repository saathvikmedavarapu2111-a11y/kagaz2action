import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DocTypeId } from "@/lib/sarvam/types";

export type UserRole = "student" | "family_elderly" | "professional" | "judge";

export const ALLOWED_ROLES = new Set<UserRole>([
  "student",
  "family_elderly",
  "professional",
  "judge",
]);

export const ROLE_LABELS: Record<UserRole, string> = {
  student: "Student",
  family_elderly: "Family / Elderly",
  professional: "Working Professional",
  judge: "Judge / Demo",
};

export interface UserDetails {
  institution?: string;
  course?: string;
  relationOrNeed?: string;
  organisation?: string;
  preferredDemo?: DocTypeId;
}

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  details: UserDetails;
  password_hash: string;
  password_salt: string;
  created_at: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  details: UserDetails;
  created_at: string;
}

export const SESSION_COOKIE = "k2a_session";

const DEFAULT_DATA_DIR = path.join(process.cwd(), ".data");
const DEFAULT_USERS_FILE = path.join(DEFAULT_DATA_DIR, "users.json");
const SECRET_FILE = path.join(DEFAULT_DATA_DIR, ".session-secret");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;

  try {
    if (fs.existsSync(SECRET_FILE)) {
      const stored = fs.readFileSync(SECRET_FILE, "utf8").trim();
      if (stored.length >= 32) return stored;
    }
    fs.mkdirSync(DEFAULT_DATA_DIR, { recursive: true });
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(SECRET_FILE, generated + "\n", { mode: 0o600 });
    return generated;
  } catch {
    return crypto.createHash("sha256").update(process.cwd()).digest("hex");
  }
}

export function hashPassword(password: string, salt?: string): {
  hash: string;
  salt: string;
} {
  const actualSalt = salt ?? crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, actualSalt, 64).toString("hex");
  return { hash: derived, salt: actualSalt };
}

export function verifyPassword(
  password: string,
  expectedHash: string,
  salt: string
): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    details: user.details,
    created_at: user.created_at,
  };
}

export function sanitizeEmail(email: unknown): string {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

export function validateSignupInput(raw: unknown): {
  ok: true;
  data: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    details: UserDetails;
  };
} | {
  ok: false;
  error: string;
} {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid request payload." };
  }
  const body = raw as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = sanitizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  const role = typeof body.role === "string" ? (body.role.trim() as UserRole) : ("" as UserRole);

  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: "Please enter your full name (2–80 characters)." };
  }
  if (!EMAIL_RE.test(email) || email.length > 160) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  if (password.length < 8 || password.length > 128) {
    return { ok: false, error: "Password must be at least 8 characters." };
  }
  if (!ALLOWED_ROLES.has(role)) {
    return {
      ok: false,
      error: "Please choose your role: Student, Family / Elderly, Working Professional, or Judge / Demo.",
    };
  }

  const rawDetails =
    body.details && typeof body.details === "object"
      ? (body.details as Record<string, unknown>)
      : {};

  const strOpt = (k: string, max = 120): string | undefined => {
    const v = rawDetails[k];
    if (typeof v !== "string") return undefined;
    const trimmed = v.trim();
    return trimmed ? trimmed.slice(0, max) : undefined;
  };

  const allowedDemos = new Set<DocTypeId>([
    "college-fee-circular",
    "utility-bill",
    "insurance-renewal",
  ]);
  const rawDemo = strOpt("preferredDemo", 40) as DocTypeId | undefined;

  const details: UserDetails = {
    institution: strOpt("institution"),
    course: strOpt("course"),
    relationOrNeed: strOpt("relationOrNeed"),
    organisation: strOpt("organisation"),
    preferredDemo: rawDemo && allowedDemos.has(rawDemo) ? rawDemo : undefined,
  };

  return { ok: true, data: { name, email, password, role, details } };
}

function readUsers(usersFile = DEFAULT_USERS_FILE): StoredUser[] {
  try {
    if (!fs.existsSync(usersFile)) return [];
    const parsed = JSON.parse(fs.readFileSync(usersFile, "utf8")) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredUser[]) : [];
  } catch {
    return [];
  }
}

function writeUsers(users: StoredUser[], usersFile = DEFAULT_USERS_FILE): void {
  fs.mkdirSync(path.dirname(usersFile), { recursive: true });
  fs.writeFileSync(usersFile, JSON.stringify(users, null, 2) + "\n", "utf8");
}

export class DuplicateEmailError extends Error {
  constructor() {
    super("An account with this email already exists. Please sign in instead.");
    this.name = "DuplicateEmailError";
  }
}

export function createUser(
  input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    details: UserDetails;
  },
  usersFile = DEFAULT_USERS_FILE
): PublicUser {
  const users = readUsers(usersFile);
  if (users.some((u) => u.email === input.email)) {
    throw new DuplicateEmailError();
  }
  const { hash, salt } = hashPassword(input.password);
  const stored: StoredUser = {
    id: `usr-${crypto.randomUUID()}`,
    name: input.name,
    email: input.email,
    role: input.role,
    details: input.details,
    password_hash: hash,
    password_salt: salt,
    created_at: new Date().toISOString(),
  };
  users.push(stored);
  writeUsers(users, usersFile);
  return toPublicUser(stored);
}

export function verifyCredentials(
  emailRaw: unknown,
  passwordRaw: unknown,
  usersFile = DEFAULT_USERS_FILE
): PublicUser | null {
  const email = sanitizeEmail(emailRaw);
  const password = typeof passwordRaw === "string" ? passwordRaw : "";
  if (!EMAIL_RE.test(email) || !password) return null;

  const users = readUsers(usersFile);
  const found = users.find((u) => u.email === email);
  if (!found) return null;
  if (!verifyPassword(password, found.password_hash, found.password_salt)) {
    return null;
  }
  return toPublicUser(found);
}

export function signSessionToken(user: PublicUser, secret = getSessionSecret()): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      user,
      iat: Date.now(),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  secret = getSessionSecret()
): PublicUser | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  try {
    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(payload)
      .digest("base64url");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { user?: PublicUser; exp?: number };
    if (!decoded.user || typeof decoded.exp !== "number" || Date.now() > decoded.exp) {
      return null;
    }
    return decoded.user;
  } catch {
    return null;
  }
}
