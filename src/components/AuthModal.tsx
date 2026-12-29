"use client";

import { useEffect, useState } from "react";
import { DEMO_DOCS, type DemoDocMeta } from "@/lib/demo-catalog";
import type { DocTypeId } from "@/lib/sarvam/types";

export type AuthUserRole = "student" | "family_elderly" | "professional" | "judge";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: AuthUserRole;
  details: {
    institution?: string;
    course?: string;
    relationOrNeed?: string;
    organisation?: string;
    preferredDemo?: DocTypeId;
  };
  created_at: string;
}

export const AUTH_ROLE_LABELS: Record<AuthUserRole, string> = {
  student: "Student",
  family_elderly: "Family / Elderly",
  professional: "Working Professional",
  judge: "Judge / Demo",
};

const ROLE_OPTIONS: Array<{ id: AuthUserRole; label: string }> = [
  { id: "student", label: "Student" },
  { id: "family_elderly", label: "Family / Elderly" },
  { id: "professional", label: "Professional" },
  { id: "judge", label: "Judge / Demo" },
];

interface AuthModalProps {
  open: boolean;
  initialMode: "signin" | "signup";
  onClose: () => void;
  onAuthenticated: (user: AuthUser, openDemoDoc?: DocTypeId) => void;
  onLaunchJudgeDemo: (doc: DemoDocMeta) => void;
}

export function AuthModal({
  open,
  initialMode,
  onClose,
  onAuthenticated,
  onLaunchJudgeDemo,
}: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AuthUserRole>("student");
  const [institution, setInstitution] = useState("");
  const [course, setCourse] = useState("");
  const [relationOrNeed, setRelationOrNeed] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [selectedDemoId, setSelectedDemoId] = useState<DocTypeId>("college-fee-circular");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/signin";
      const payload =
        mode === "signup"
          ? {
              name: name.trim(),
              email: email.trim(),
              password,
              role,
              details: {
                institution: role === "student" ? institution.trim() : undefined,
                course: role === "student" ? course.trim() : undefined,
                relationOrNeed:
                  role === "family_elderly" ? relationOrNeed.trim() : undefined,
                organisation:
                  role === "professional" ? organisation.trim() : undefined,
                preferredDemo: role === "judge" ? selectedDemoId : undefined,
              },
            }
          : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => null)) as {
        user?: AuthUser;
        error?: string;
      } | null;

      if (!res.ok || !data?.user) {
        setError(data?.error ?? "Unable to continue. Please check your details.");
        return;
      }

      onAuthenticated(
        data.user,
        mode === "signup" && role === "judge" ? selectedDemoId : undefined
      );
      setPassword("");
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="k2a-auth-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#181512]/55 p-4 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        data-lenis-prevent
        className="sheet-settle relative max-h-[92vh] w-full max-w-[440px] overflow-y-auto rounded-[6px] border border-[#E0D8CB] bg-[#FDFBF7] px-6 py-6 text-[#181512] shadow-[0_24px_64px_rgba(24,21,18,0.22)] sm:px-7 sm:py-7"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Minimal header */}
        <div className="flex items-center justify-between gap-4">
          <h2
            id="k2a-auth-title"
            className="text-[22px] font-semibold tracking-[-0.025em] text-[#181512]"
          >
            {mode === "signup" ? "Create account" : "Sign in"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[18px] leading-none text-[#575046] transition-colors hover:bg-[#F3EEE4] hover:text-[#181512] cursor-pointer"
          >
            ×
          </button>
        </div>

        {/* Clean underline tabs */}
        <div className="mt-4 flex gap-6 border-b border-[#E0D8CB]">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
            }}
            className={`-mb-px border-b-2 pb-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
              mode === "signin"
                ? "border-[#181512] text-[#181512]"
                : "border-transparent text-[#575046] hover:text-[#181512]"
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
            className={`-mb-px border-b-2 pb-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
              mode === "signup"
                ? "border-[#181512] text-[#181512]"
                : "border-transparent text-[#575046] hover:text-[#181512]"
            }`}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === "signup" && (
            <div>
              <span className="block text-[13px] font-medium text-[#575046]">
                I am a
              </span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ROLE_OPTIONS.map((opt) => {
                  const active = role === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRole(opt.id)}
                      aria-pressed={active}
                      className={`rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-[#181512] bg-[#181512] text-[#FDFBF7]"
                          : "border-[#E0D8CB] bg-white text-[#575046] hover:border-[#181512] hover:text-[#181512]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {mode === "signup" && (
            <div>
              <label
                htmlFor="k2a-auth-name"
                className="block text-[13px] font-medium text-[#575046]"
              >
                Full name
              </label>
              <input
                id="k2a-auth-name"
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1.5 h-10 w-full rounded-[4px] border border-[#D8CFC2] bg-white px-3 text-[14px] text-[#181512] placeholder:text-[#9A9082] focus:border-[#181512] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="k2a-auth-email"
              className="block text-[13px] font-medium text-[#575046]"
            >
              Email
            </label>
            <input
              id="k2a-auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 h-10 w-full rounded-[4px] border border-[#D8CFC2] bg-white px-3 text-[14px] text-[#181512] placeholder:text-[#9A9082] focus:border-[#181512] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="k2a-auth-password"
              className="block text-[13px] font-medium text-[#575046]"
            >
              Password
            </label>
            <input
              id="k2a-auth-password"
              type="password"
              required
              minLength={mode === "signup" ? 8 : 1}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === "signup" ? "At least 8 characters" : "Your password"
              }
              className="mt-1.5 h-10 w-full rounded-[4px] border border-[#D8CFC2] bg-white px-3 text-[14px] text-[#181512] placeholder:text-[#9A9082] focus:border-[#181512] focus:outline-none"
            />
          </div>

          {mode === "signup" && role === "student" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="k2a-auth-institution"
                  className="block text-[13px] font-medium text-[#575046]"
                >
                  College
                </label>
                <input
                  id="k2a-auth-institution"
                  type="text"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="Optional"
                  className="mt-1.5 h-10 w-full rounded-[4px] border border-[#D8CFC2] bg-white px-3 text-[14px] text-[#181512] placeholder:text-[#9A9082] focus:border-[#181512] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="k2a-auth-course"
                  className="block text-[13px] font-medium text-[#575046]"
                >
                  Course
                </label>
                <input
                  id="k2a-auth-course"
                  type="text"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="Optional"
                  className="mt-1.5 h-10 w-full rounded-[4px] border border-[#D8CFC2] bg-white px-3 text-[14px] text-[#181512] placeholder:text-[#9A9082] focus:border-[#181512] focus:outline-none"
                />
              </div>
            </div>
          )}

          {mode === "signup" && role === "family_elderly" && (
            <div>
              <label
                htmlFor="k2a-auth-family"
                className="block text-[13px] font-medium text-[#575046]"
              >
                Paperwork focus
              </label>
              <input
                id="k2a-auth-family"
                type="text"
                value={relationOrNeed}
                onChange={(e) => setRelationOrNeed(e.target.value)}
                placeholder="e.g., Bills & renewals (optional)"
                className="mt-1.5 h-10 w-full rounded-[4px] border border-[#D8CFC2] bg-white px-3 text-[14px] text-[#181512] placeholder:text-[#9A9082] focus:border-[#181512] focus:outline-none"
              />
            </div>
          )}

          {mode === "signup" && role === "professional" && (
            <div>
              <label
                htmlFor="k2a-auth-org"
                className="block text-[13px] font-medium text-[#575046]"
              >
                Organisation
              </label>
              <input
                id="k2a-auth-org"
                type="text"
                value={organisation}
                onChange={(e) => setOrganisation(e.target.value)}
                placeholder="Optional"
                className="mt-1.5 h-10 w-full rounded-[4px] border border-[#D8CFC2] bg-white px-3 text-[14px] text-[#181512] placeholder:text-[#9A9082] focus:border-[#181512] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-[4px] border border-[#B43628]/35 bg-[#B43628]/5 px-3 py-2 text-[13px] text-[#B43628]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex h-10 w-full items-center justify-center rounded-[4px] bg-[#181512] px-4 text-[14px] font-medium text-[#FDFBF7] transition-colors hover:bg-[#2F2923] disabled:opacity-60 cursor-pointer"
          >
            {submitting
              ? mode === "signup"
                ? "Creating account…"
                : "Signing in…"
              : mode === "signup"
                ? "Create account"
                : "Sign in"}
          </button>
        </form>

        {/* Minimal judge demo links */}
        {mode === "signup" && (
          <div className="mt-6 border-t border-[#E0D8CB] pt-4">
            <p className="text-[12.5px] text-[#575046]">
              Reviewing as a judge? Skip sign up and open a demo:
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {DEMO_DOCS.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => {
                    setSelectedDemoId(doc.id);
                    onLaunchJudgeDemo(doc);
                    onClose();
                  }}
                  className="rounded-full border border-[#D8CFC2] bg-[#F3EEE4]/65 px-3 py-1 text-[12.5px] font-medium text-[#181512] transition-colors hover:border-[#B43628] hover:text-[#B43628] cursor-pointer"
                >
                  {doc.switcherLabel} ↗
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
