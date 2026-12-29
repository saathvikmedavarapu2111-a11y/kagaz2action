import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  createUser,
  DuplicateEmailError,
  hashPassword,
  signSessionToken,
  toPublicUser,
  validateSignupInput,
  verifyCredentials,
  verifyPassword,
  verifySessionToken,
} from "../src/lib/auth/store";

function withTempUsersFile(fn: (usersFile: string) => void) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "k2a-auth-test-"));
  const usersFile = path.join(dir, "users.json");
  try {
    fn(usersFile);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("happy: signup stores salted hash, strips secrets, and signin verifies credentials (AC2, AC4)", () => {
  withTempUsersFile((usersFile) => {
    const check = validateSignupInput({
      name: "  Aarav Sharma ",
      email: "  AARAV@Example.COM ",
      password: "strong-password-123",
      role: "student",
      details: { institution: "SVIT", course: "B.Tech CSE Sem 6" },
    });
    assert.equal(check.ok, true);
    if (!check.ok) return;

    const user = createUser(check.data, usersFile);
    assert.equal(user.email, "aarav@example.com");
    assert.equal(user.name, "Aarav Sharma");
    assert.equal(user.role, "student");
    assert.equal(user.details.institution, "SVIT");
    assert.equal("password_hash" in user, false);
    assert.equal("password_salt" in user, false);

    // Persisted file contains hash/salt, never plaintext password
    const raw = fs.readFileSync(usersFile, "utf8");
    assert.equal(raw.includes("strong-password-123"), false);
    assert.equal(raw.includes("password_hash"), true);
    assert.equal(raw.includes("password_salt"), true);

    // Sign in succeeds with case-insensitive email
    const signedIn = verifyCredentials("aarav@example.com", "strong-password-123", usersFile);
    assert.ok(signedIn);
    assert.equal(signedIn.id, user.id);
    assert.equal("password_hash" in signedIn, false);
  });
});

test("state: duplicate email raises DuplicateEmailError (AC4)", () => {
  withTempUsersFile((usersFile) => {
    const base = {
      name: "Judge One",
      email: "judge@example.com",
      password: "password-one-123",
      role: "judge" as const,
      details: { preferredDemo: "utility-bill" as const },
    };
    createUser(base, usersFile);
    assert.throws(
      () => createUser({ ...base, name: "Judge Two" }, usersFile),
      DuplicateEmailError
    );
  });
});

test("error: wrong password or unknown email returns null (AC4)", () => {
  withTempUsersFile((usersFile) => {
    createUser(
      {
        name: "Meera Nair",
        email: "meera@example.com",
        password: "correct-horse-battery",
        role: "family_elderly",
        details: { relationOrNeed: "Electricity bills" },
      },
      usersFile
    );
    assert.equal(verifyCredentials("meera@example.com", "wrong-password", usersFile), null);
    assert.equal(verifyCredentials("nobody@example.com", "correct-horse-battery", usersFile), null);
    assert.equal(verifyCredentials("bad-email", "correct-horse-battery", usersFile), null);
    assert.equal(verifyCredentials(null, undefined, usersFile), null);
  });
});

test("boundary & input: validateSignupInput rejects bad email, short password, invalid role, malformed payloads (AC3, AC4)", () => {
  assert.equal(validateSignupInput(null).ok, false);
  assert.equal(validateSignupInput("not-an-object").ok, false);
  assert.equal(
    validateSignupInput({
      name: "A",
      email: "a@b.com",
      password: "valid-password",
      role: "student",
    }).ok,
    false
  );
  assert.equal(
    validateSignupInput({
      name: "Valid Name",
      email: "not-an-email",
      password: "valid-password",
      role: "student",
    }).ok,
    false
  );
  assert.equal(
    validateSignupInput({
      name: "Valid Name",
      email: "valid@example.com",
      password: "short",
      role: "student",
    }).ok,
    false
  );
  assert.equal(
    validateSignupInput({
      name: "Valid Name",
      email: "valid@example.com",
      password: "valid-password",
      role: "admin",
    }).ok,
    false
  );
});

test("security: tampered, malformed, wrong-secret, or expired session tokens return null (AC2, AC4)", () => {
  const secretA = "a".repeat(32);
  const secretB = "b".repeat(32);
  const publicUser = toPublicUser({
    id: "usr-1",
    name: "Test User",
    email: "test@example.com",
    role: "professional",
    details: { organisation: "Acme" },
    password_hash: "deadbeef",
    password_salt: "cafebabe",
    created_at: new Date().toISOString(),
  });
  assert.equal("password_hash" in publicUser, false);

  const token = signSessionToken(publicUser, secretA);
  const verified = verifySessionToken(token, secretA);
  assert.ok(verified);
  assert.equal(verified.email, "test@example.com");

  // Wrong secret
  assert.equal(verifySessionToken(token, secretB), null);
  // Tampered signature
  assert.equal(verifySessionToken(token.slice(0, -1) + (token.endsWith("A") ? "B" : "A"), secretA), null);
  // Tampered payload
  const [, sig] = token.split(".");
  const fakePayload = Buffer.from(
    JSON.stringify({ sub: "usr-1", user: { ...publicUser, role: "judge" }, exp: Date.now() + 60_000 }),
    "utf8"
  ).toString("base64url");
  assert.equal(verifySessionToken(`${fakePayload}.${sig}`, secretA), null);
  // Malformed / missing
  assert.equal(verifySessionToken(undefined, secretA), null);
  assert.equal(verifySessionToken("only-one-part", secretA), null);
  assert.equal(verifySessionToken("a.b.c", secretA), null);
  // Expired token
  const expiredPayload = Buffer.from(
    JSON.stringify({ sub: "usr-1", user: publicUser, exp: Date.now() - 1_000 }),
    "utf8"
  ).toString("base64url");
  const { createHmac } = require("node:crypto") as typeof import("node:crypto");
  const expiredSig = createHmac("sha256", secretA).update(expiredPayload).digest("base64url");
  assert.equal(verifySessionToken(`${expiredPayload}.${expiredSig}`, secretA), null);
});

test("security: judge preferredDemo strips unknown document types (AC3, AC4)", () => {
  const check = validateSignupInput({
    name: "Judge Demo",
    email: "judge.demo@example.com",
    password: "valid-password-9",
    role: "judge",
    details: { preferredDemo: "../../../etc/passwd" },
  });
  assert.equal(check.ok, true);
  if (check.ok) {
    assert.equal(check.data.details.preferredDemo, undefined);
  }
});

test("property: scrypt hash/verify invariant holds across 30 generated passwords with distinct salts (AC2, AC4)", () => {
  for (let i = 0; i < 30; i += 1) {
    const pw = `Kagaz-${i}-pass-₹-${String.fromCharCode(65 + (i % 26))}`;
    const h1 = hashPassword(pw);
    const h2 = hashPassword(pw);
    assert.notEqual(h1.salt, h2.salt);
    assert.notEqual(h1.hash, h2.hash);
    assert.equal(verifyPassword(pw, h1.hash, h1.salt), true);
    assert.equal(verifyPassword(pw + "x", h1.hash, h1.salt), false);
    assert.equal(verifyPassword(pw, h1.hash, h2.salt), false);
  }
});
