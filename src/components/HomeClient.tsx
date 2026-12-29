"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  AUTH_ROLE_LABELS,
  AuthModal,
  type AuthUser,
} from "@/components/AuthModal";
import { DocumentChat } from "@/components/DocumentChat";
import { VoiceBriefSlot } from "@/components/VoiceBriefSlot";
import { WebContextCard } from "@/components/WebContextCard";
import { DEMO_DOCS, type DemoDocMeta } from "@/lib/demo-catalog";
import type {
  DocTypeId,
  FieldAnnotation,
  SarvamExtractResultEnvelope,
} from "@/lib/sarvam/types";
import type { WebContextResult } from "@/lib/web-context/types";
import type { UploadedDocRecord } from "@/lib/uploads/store";

interface HomeClientProps {
  apiConfigured: boolean;
}

const LOOP_STEPS = [
  {
    num: "01",
    title: "Read with source proof",
    desc: "Dates, amounts, and line items are pulled straight from the document with page location attached.",
  },
  {
    num: "02",
    title: "Confirm & flag issues",
    desc: "Rule checks catch blank signatures, totals that do not add up, urgent deadlines, and sudden premium jumps.",
  },
  {
    num: "03",
    title: "Draft & voice brief",
    desc: "Next-step messages stay strictly grounded in verified facts, paired with a 15-second Hindi or Telugu brief.",
  },
  {
    num: "04",
    title: "Close with receipt",
    desc: "Your checklist stays open until you attach proof of completion so nothing slips through the cracks.",
  },
];

const FIELD_LABELS: Record<string, string> = {
  institution_name: "Institution",
  provider_name: "Provider",
  insurer_name: "Insurer",
  circular_title: "Title",
  course_or_semester: "Course",
  consumer_name: "Consumer",
  bill_period: "Period",
  units_consumed: "Units",
  policy_holder_name: "Holder",
  policy_type: "Plan",
  coverage_amount_inr: "Cover",
  deadline_date: "Deadline",
  due_date: "Due date",
  renewal_due_date: "Renewal date",
  total_amount_inr: "Total",
  late_fee_inr: "Late fee",
  premium_amount_inr: "Renewal premium",
  previous_premium_inr: "Prev. premium",
  signature_present: "Signature",
  account_number: "Account",
  policy_number: "Policy",
};

function formatInr(val: unknown): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return "—";
  return `₹${num.toLocaleString("en-IN")}`;
}

function formatDeadlineUrgency(iso: unknown): { label: string; urgent: boolean } | null {
  if (typeof iso !== "string" || !iso.trim()) return null;
  const dueMs = new Date(`${iso}T23:59:59+05:30`).getTime();
  if (Number.isNaN(dueMs)) return null;
  const diffDays = Math.ceil((dueMs - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: "Deadline passed", urgent: true };
  if (diffDays === 0) return { label: "Due today", urgent: true };
  if (diffDays <= 3) {
    return {
      label: `Due in ${diffDays} day${diffDays === 1 ? "" : "s"} · urgent`,
      urgent: true,
    };
  }
  return { label: `Due in ${diffDays} days`, urgent: false };
}

function formatReadableDate(iso: unknown): string {
  if (typeof iso !== "string" || !iso.trim()) {
    return "Deadline unknown — not guessed";
  }
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function buildHumanAnomaly(
  docId: DocTypeId,
  result: Record<string, unknown>,
  fallback: string
): string {
  if (docId === "college-fee-circular") {
    return result.signature_present === false
      ? "The authorized signature block is blank — verify with the Accounts Office before submitting."
      : fallback;
  }
  if (docId === "utility-bill") {
    const items = Array.isArray(result.line_items)
      ? (result.line_items as Array<{ amount_inr?: number | null }>)
      : [];
    const sum = items.reduce((acc, item) => acc + (Number(item.amount_inr) || 0), 0);
    const total = Number(result.total_amount_inr) || 0;
    if (sum > 0 && sum !== total) {
      return `Charges add up to ${formatInr(sum)}, but the printed total is ${formatInr(total)} — a ${formatInr(Math.abs(total - sum))} mismatch.`;
    }
  }
  if (docId === "insurance-renewal") {
    const curr = Number(result.premium_amount_inr) || 0;
    const prev = Number(result.previous_premium_inr) || 0;
    if (prev > 0 && curr > prev) {
      const pct = Math.round(((curr - prev) / prev) * 100);
      return `Renewal premium rose ${pct}% compared to last year (from ${formatInr(prev)} to ${formatInr(curr)}).`;
    }
  }
  return fallback;
}

/** Crisp solid geometric K / forward-action monogram badge. */
function PaperActionMark({ dark }: { dark: boolean }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        width="32"
        height="32"
        rx="6"
        fill={dark ? "#181512" : "#B43628"}
      />
      <path d="M8 7.5H12V24.5H8V7.5Z" fill="#FDFBF7" />
      <path
        d="M12.5 16L20.5 7.5H25L17 16L25 24.5H20.5L12.5 16Z"
        fill="#FDFBF7"
      />
    </svg>
  );
}

interface HighlightBox {
  key: string;
  label: string;
  bbox: [number, number, number, number];
}

function extractHighlightBoxes(
  annotations: Record<string, FieldAnnotation | unknown>
): HighlightBox[] {
  const boxes: HighlightBox[] = [];
  for (const [key, value] of Object.entries(annotations)) {
    const ann = value as Partial<FieldAnnotation> | null;
    if (!ann || !Array.isArray(ann.sources) || ann.sources.length === 0) continue;
    const src = ann.sources[0];
    if (!src || !Array.isArray(src.bbox_norm) || src.bbox_norm.length !== 4) continue;
    boxes.push({
      key,
      label: FIELD_LABELS[key] ?? key,
      bbox: src.bbox_norm,
    });
  }
  return boxes;
}

type ActiveSource =
  | { kind: "demo"; docId: DocTypeId }
  | { kind: "upload"; uploadId: string };

type UploadedDocView = UploadedDocRecord & { cached?: boolean };

const GUEST_UPLOADS_KEY = "k2a_guest_uploads_v1";

function readGuestUploads(): UploadedDocView[] {
  try {
    const raw = window.sessionStorage.getItem(GUEST_UPLOADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as UploadedDocView[]) : [];
  } catch {
    return [];
  }
}

function writeGuestUploads(docs: UploadedDocView[]): void {
  try {
    window.sessionStorage.setItem(GUEST_UPLOADS_KEY, JSON.stringify(docs));
  } catch {
    // ignore storage quota errors
  }
}

export function HomeClient({ apiConfigured }: HomeClientProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeSource, setActiveSource] = useState<ActiveSource>({
    kind: "demo",
    docId: DEMO_DOCS[0].id,
  });
  const [loadingDoc, setLoadingDoc] = useState<DocTypeId | null>(null);
  const [resultsByDoc, setResultsByDoc] = useState<
    Partial<Record<DocTypeId, SarvamExtractResultEnvelope>>
  >({});
  const [errorInfo, setErrorInfo] = useState<{
    source: string;
    message: string;
  } | null>(null);
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showHighlights, setShowHighlights] = useState(true);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<{
    file: File;
    name: string;
    sizeKb: string;
  } | null>(null);
  const [uploadDocType, setUploadDocType] = useState<DocTypeId>("college-fee-circular");
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [userUploads, setUserUploads] = useState<UploadedDocView[]>([]);
  const [guestUploads, setGuestUploads] = useState<UploadedDocView[]>([]);
  const [webContextByKey, setWebContextByKey] = useState<
    Record<string, WebContextResult>
  >({});
  const [webLoadingKey, setWebLoadingKey] = useState<string | null>(null);
  const [webErrorByKey, setWebErrorByKey] = useState<Record<string, string>>({});
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signup");

  const heroBgRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);

  const visibleUploads = user ? userUploads : guestUploads;
  const uploadedDoc: UploadedDocView | null =
    activeSource.kind === "upload"
      ? visibleUploads.find((u) => u.id === activeSource.uploadId) ?? null
      : null;
  const activeDoc: DemoDocMeta =
    DEMO_DOCS.find(
      (d) => d.id === (activeSource.kind === "demo" ? activeSource.docId : DEMO_DOCS[activeIndex].id)
    ) ?? DEMO_DOCS[activeIndex];
  const activeResult = uploadedDoc ? null : (resultsByDoc[activeDoc.id] ?? null);
  const webKey = uploadedDoc ? `up:${uploadedDoc.id}` : `doc:${activeDoc.id}`;
  const activeWebContext = webContextByKey[webKey] ?? null;
  const activeWebError = webErrorByKey[webKey] ?? null;
  const uploadedFileUrl = uploadedDoc
    ? `/api/documents/file?id=${encodeURIComponent(uploadedDoc.id)}`
    : null;
  const uploadedIsPdf = Boolean(
    uploadedDoc &&
      (uploadedDoc.mime_type === "application/pdf" ||
        uploadedDoc.filename.toLowerCase().endsWith(".pdf"))
  );

  // Load current signed-in session on mount
  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { user?: AuthUser | null } | null) => {
        if (cancelled) return;
        const nextUser = data && "user" in data ? (data.user ?? null) : null;
        setUser(nextUser);
        if (!nextUser) {
          const g = readGuestUploads();
          setGuestUploads(g);
          if (g.length > 0) {
            setActiveSource({ kind: "upload", uploadId: g[0].id });
          }
        }
        setSessionReady(true);
      })
      .catch(() => {
        if (!cancelled) setSessionReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load signed-in user's persisted uploads whenever the authenticated user changes
  useEffect(() => {
    if (!sessionReady) return;
    if (!user) {
      setUserUploads([]);
      return;
    }
    // Never expose guest uploads to a signed-in account
    setGuestUploads([]);
    try {
      window.sessionStorage.removeItem(GUEST_UPLOADS_KEY);
    } catch {
      // ignore
    }

    let cancelled = false;
    fetch("/api/documents/upload")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { documents?: UploadedDocView[] } | null) => {
        if (cancelled) return;
        const docs = Array.isArray(data?.documents) ? data.documents : [];
        setUserUploads(docs);
        setActiveSource((prev) => {
          if (prev.kind === "upload" && docs.some((d) => d.id === prev.uploadId)) {
            return prev;
          }
          if (docs.length > 0) {
            return { kind: "upload", uploadId: docs[0].id };
          }
          return { kind: "demo", docId: DEMO_DOCS[0].id };
        });
      })
      .catch(() => {
        if (!cancelled) setUserUploads([]);
      });
    return () => {
      cancelled = true;
    };
  }, [user, sessionReady]);

  const openAuth = (mode: "signin" | "signup") => {
    setMobileMenuOpen(false);
    setAuthMode(mode);
    setAuthOpen(true);
  };

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    try {
      await fetch("/api/auth/signout", { method: "POST" });
    } finally {
      setUser(null);
      setUserUploads([]);
      setWebContextByKey({});
      setWebErrorByKey({});
      setActiveSource({ kind: "demo", docId: DEMO_DOCS[0].id });
    }
  };

  // Check cached Web Context quietly when switching active document (never wastes API calls)
  useEffect(() => {
    if (webContextByKey[webKey]) return;
    let cancelled = false;
    const query = uploadedDoc
      ? `/api/web-context?uploadedDocId=${encodeURIComponent(uploadedDoc.id)}`
      : `/api/web-context?doc=${activeDoc.id}`;
    fetch(query)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data || !data.status) return;
        setWebContextByKey((prev) => ({
          ...prev,
          [webKey]: data as WebContextResult,
        }));
      })
      .catch(() => {
        // Ignore silent cache lookup error
      });
    return () => {
      cancelled = true;
    };
  }, [webKey, uploadedDoc, activeDoc.id, webContextByKey]);

  useEffect(() => {
    let rafId = 0;
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const update = () => {
      const y = window.scrollY;
      const heroHeight = heroRef.current?.offsetHeight ?? window.innerHeight;
      setScrolledPastHero(y > heroHeight - 90);

      if (!prefersReduced && heroBgRef.current) {
        // Bounded subtle parallax inside an overscaled -inset-y-[10%] container so no top gap opens
        const maxShift = 44;
        const shift = Math.min((y / Math.max(heroHeight, 1)) * maxShift, maxShift);
        heroBgRef.current.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
      }
      rafId = 0;
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (!zoomOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomOpen]);

  const scrollToTop = () => {
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCycle = (delta: number) => {
    const nextIdx = (activeIndex + delta + DEMO_DOCS.length) % DEMO_DOCS.length;
    setActiveIndex(nextIdx);
    setActiveSource({ kind: "demo", docId: DEMO_DOCS[nextIdx].id });
    setErrorInfo(null);
  };

  const handleTryDemo = async (
    doc: DemoDocMeta,
    source: string,
    scrollTarget?: string
  ) => {
    const idx = DEMO_DOCS.findIndex((d) => d.id === doc.id);
    if (idx !== -1) setActiveIndex(idx);
    setActiveSource({ kind: "demo", docId: doc.id });
    setMobileMenuOpen(false);

    setLoadingDoc(doc.id);
    setErrorInfo(null);
    try {
      const res = await fetch(`/api/documents/demo?doc=${doc.id}`);
      if (!res.ok) throw new Error("Unable to load demo task right now.");
      const data = (await res.json()) as SarvamExtractResultEnvelope;
      setResultsByDoc((prev) => ({ ...prev, [doc.id]: data }));
      if (scrollTarget) {
        const el = document.getElementById(scrollTarget);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch (err) {
      setErrorInfo({
        source,
        message:
          err instanceof Error
            ? err.message
            : "Could not load demo document. Please try again.",
      });
    } finally {
      setLoadingDoc(null);
    }
  };

  const handleFetchWebContext = async (refresh = false) => {
    const key = webKey;
    setWebLoadingKey(key);
    setWebErrorByKey((prev) => ({ ...prev, [key]: "" }));
    try {
      const res = await fetch("/api/web-context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          uploadedDoc
            ? { uploadedDocId: uploadedDoc.id, refresh }
            : { doc: activeDoc.id, refresh }
        ),
      });
      const data = (await res.json()) as WebContextResult & { error?: string };
      if (!res.ok && !data.status) {
        throw new Error(data.error ?? "Could not fetch official web context.");
      }
      setWebContextByKey((prev) => ({ ...prev, [key]: data }));
    } catch (err) {
      setWebErrorByKey((prev) => ({
        ...prev,
        [key]:
          err instanceof Error
            ? err.message
            : "Could not check official sources right now.",
      }));
    } finally {
      setWebLoadingKey(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setUploadError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const allowed = /\.(pdf|png|jpe?g|webp)$/i.test(file.name);
    if (!allowed) {
      setSelectedFile(null);
      setUploadError("Unsupported file type. Please choose a PDF, PNG, JPG, or WebP document.");
      return;
    }
    setSelectedFile({
      file,
      name: file.name,
      sizeKb: `${Math.max(1, Math.round(file.size / 1024))} KB`,
    });
  };

  const handleUploadProcess = async () => {
    if (!selectedFile || uploadingDoc) return;
    setUploadingDoc(true);
    setUploadError(null);
    try {
      const form = new FormData();
      form.append("file", selectedFile.file);
      form.append("docType", uploadDocType);
      const res = await fetch("/api/documents/upload", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as UploadedDocView & {
        error?: string;
      };
      if (!res.ok || data.error) {
        throw new Error(data.error ?? "Sarvam Document AI could not read this file.");
      }
      if (user) {
        setUserUploads((prev) => [data, ...prev.filter((u) => u.id !== data.id)]);
      } else {
        setGuestUploads((prev) => {
          const next = [data, ...prev.filter((u) => u.id !== data.id)];
          writeGuestUploads(next);
          return next;
        });
      }
      setActiveSource({ kind: "upload", uploadId: data.id });
      const el = document.getElementById("demo");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : "Could not process document right now. Please try again."
      );
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleRemoveUpload = async (docIdToRemove: string) => {
    try {
      await fetch(`/api/documents/upload?id=${encodeURIComponent(docIdToRemove)}`, {
        method: "DELETE",
      });
    } catch {
      // still remove from UI state
    }
    if (user) {
      setUserUploads((prev) => prev.filter((u) => u.id !== docIdToRemove));
    } else {
      setGuestUploads((prev) => {
        const next = prev.filter((u) => u.id !== docIdToRemove);
        writeGuestUploads(next);
        return next;
      });
    }
    setActiveSource({ kind: "demo", docId: activeDoc.id });
  };

  const isLoadingAny = loadingDoc !== null;
  const activeAnnotations = uploadedDoc ? uploadedDoc.annotations : activeResult?.annotations;
  const highlightBoxes = activeAnnotations
    ? extractHighlightBoxes(activeAnnotations)
    : [];

  const deadlineValue = uploadedDoc
    ? uploadedDoc.analysis.deadline_label
    : activeResult
      ? formatReadableDate(
          activeResult.result.deadline_date ??
            activeResult.result.due_date ??
            activeResult.result.renewal_due_date
        )
      : activeDoc.keyDateValue;

  const amountValue = uploadedDoc
    ? uploadedDoc.analysis.amount_label
    : activeResult
      ? formatInr(
          activeResult.result.total_amount_inr ??
            activeResult.result.premium_amount_inr
        )
      : activeDoc.keyAmountValue;

  const anomalySentence = uploadedDoc
    ? uploadedDoc.analysis.anomaly_sentence
    : activeResult
      ? buildHumanAnomaly(
          activeDoc.id,
          activeResult.result,
          activeDoc.anomalySentence
        )
      : activeDoc.anomalySentence;

  const activeDeadlineIso = uploadedDoc
    ? uploadedDoc.analysis.deadline_iso
    : activeResult
      ? (activeResult.result.deadline_date ??
          activeResult.result.due_date ??
          activeResult.result.renewal_due_date)
      : null;

  const deadlineUrgency = formatDeadlineUrgency(activeDeadlineIso);

  const requiredDocs: string[] = (() => {
    const src = uploadedDoc ? uploadedDoc.result : activeResult?.result;
    if (!src || !Array.isArray(src.required_documents)) return [];
    return (src.required_documents as unknown[]).filter(
      (x): x is string => typeof x === "string" && x.trim().length > 0
    );
  })();

  const officeContact: string | null = (() => {
    const src = uploadedDoc ? uploadedDoc.result : activeResult?.result;
    if (!src || typeof src.contact !== "string" || !src.contact.trim()) return null;
    return src.contact.trim();
  })();

  const viewTitle = uploadedDoc ? uploadedDoc.analysis.title : activeDoc.title;
  const viewEntity = uploadedDoc
    ? `${uploadedDoc.filename} · ${uploadedDoc.analysis.organisation ?? "Uploaded document"}`
    : activeDoc.entity;
  const viewNextAction = uploadedDoc
    ? uploadedDoc.analysis.next_action
    : activeDoc.nextAction;

  return (
    <div className="min-h-screen w-full bg-[#FDFBF7] text-[#181512]">
      {/* FIXED TRANSLUCENT NAV — stays single row from 1024px to 1400px+ */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
          scrolledPastHero || mobileMenuOpen
            ? "border-b border-[#E0D8CB] bg-[#FDFBF7]/95 text-[#181512] backdrop-blur-md"
            : "bg-transparent text-[#FDFBF7]"
        }`}
      >
        <div className="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between gap-4 px-5 md:px-8">
          <button
            type="button"
            onClick={scrollToTop}
            className="flex shrink-0 items-center gap-2 whitespace-nowrap text-left cursor-pointer"
          >
            <PaperActionMark dark={scrolledPastHero || mobileMenuOpen} />
            <span className="text-[16px] font-semibold tracking-[-0.02em]">
              Kagaz2Action
            </span>
          </button>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-6 whitespace-nowrap text-[14px] font-medium lg:flex"
          >
            <a href="#supported-docs" className="opacity-85 transition-opacity hover:opacity-100">
              Documents
            </a>
            <a href="#demo" className="opacity-85 transition-opacity hover:opacity-100">
              Demo
            </a>
            <a href="#upload" className="opacity-85 transition-opacity hover:opacity-100">
              Upload
            </a>
            <a href="#how-it-works" className="opacity-85 transition-opacity hover:opacity-100">
              How it works
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-3">
            {/* Single honest demo-data pill across the entire page */}
            <span
              className={`hidden whitespace-nowrap rounded-[2px] border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] sm:inline-block ${
                scrolledPastHero || mobileMenuOpen
                  ? "border-[#C7BDAE] text-[#575046]"
                  : "border-[#FDFBF7]/35 text-[#FDFBF7]/90"
              }`}
            >
              {apiConfigured ? "Live" : "Demo data"}
            </span>

            {user ? (
              <div className="flex items-center gap-2">
                <span
                  className={`hidden whitespace-nowrap rounded-[2px] border px-2.5 py-1 text-[12px] font-medium md:inline-flex md:items-center md:gap-1.5 ${
                    scrolledPastHero || mobileMenuOpen
                      ? "border-[#C7BDAE] bg-[#F3EEE4] text-[#181512]"
                      : "border-[#FDFBF7]/35 bg-[#181512]/40 text-[#FDFBF7]"
                  }`}
                >
                  <span className="max-w-[130px] truncate">{user.name}</span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.05em] opacity-75">
                    {AUTH_ROLE_LABELS[user.role]}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[2px] border px-3 text-[12px] font-semibold transition-colors cursor-pointer ${
                    scrolledPastHero || mobileMenuOpen
                      ? "border-[#181512] text-[#181512] hover:bg-[#181512] hover:text-[#FDFBF7]"
                      : "border-[#FDFBF7]/45 text-[#FDFBF7] hover:bg-[#FDFBF7]/15"
                  }`}
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openAuth("signin")}
                  className={`hidden h-9 shrink-0 items-center whitespace-nowrap rounded-[2px] border px-3 text-[12px] font-semibold transition-colors sm:inline-flex cursor-pointer ${
                    scrolledPastHero || mobileMenuOpen
                      ? "border-[#C7BDAE] text-[#181512] hover:border-[#181512]"
                      : "border-[#FDFBF7]/40 text-[#FDFBF7] hover:bg-[#FDFBF7]/10"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => openAuth("signup")}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[2px] px-3.5 text-[12px] font-semibold transition-colors cursor-pointer ${
                    scrolledPastHero || mobileMenuOpen
                      ? "bg-[#181512] text-[#FDFBF7] hover:bg-[#2F2923]"
                      : "bg-[#FDFBF7] text-[#181512] hover:bg-[#F3EEE4]"
                  }`}
                >
                  <span>Sign up</span>
                  <span aria-hidden="true">↗</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              className={`inline-flex h-9 items-center rounded-[2px] border px-2.5 text-[12px] font-medium lg:hidden cursor-pointer ${
                scrolledPastHero || mobileMenuOpen
                  ? "border-[#C7BDAE] text-[#181512]"
                  : "border-[#FDFBF7]/35 text-[#FDFBF7]"
              }`}
            >
              {mobileMenuOpen ? "Close" : "Menu"}
            </button>
          </div>
        </div>

        {/* Mobile menu panel */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile"
            className="border-t border-[#E0D8CB] bg-[#FDFBF7] px-5 py-4 lg:hidden"
          >
            <div className="flex flex-col gap-3 text-[15px] font-medium text-[#181512]">
              <a href="#supported-docs" onClick={() => setMobileMenuOpen(false)}>
                Documents
              </a>
              <a href="#demo" onClick={() => setMobileMenuOpen(false)}>
                Demo
              </a>
              <a href="#upload" onClick={() => setMobileMenuOpen(false)}>
                Upload
              </a>
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>
                How it works
              </a>
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[#E0D8CB] pt-3">
                {user ? (
                  <>
                    <span className="text-[13px] font-medium text-[#575046]">
                      {user.name} · {AUTH_ROLE_LABELS[user.role]}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="rounded-[2px] border border-[#181512] px-3 py-1.5 text-[12px] font-semibold text-[#181512] cursor-pointer"
                    >
                      Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openAuth("signin")}
                      className="rounded-[2px] border border-[#C7BDAE] px-3 py-1.5 text-[12px] font-semibold text-[#181512] cursor-pointer"
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      onClick={() => openAuth("signup")}
                      className="rounded-[2px] bg-[#181512] px-3 py-1.5 text-[12px] font-semibold text-[#FDFBF7] cursor-pointer"
                    >
                      Sign up / Judge demo
                    </button>
                  </>
                )}
              </div>
              <span className="mt-1 inline-block w-fit rounded-[2px] border border-[#C7BDAE] px-2 py-0.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[#575046] sm:hidden">
                {apiConfigured ? "Live" : "Demo data"}
              </span>
            </div>
          </nav>
        )}
      </header>

      {/* HERO — warm editorial paperwork backdrop, oversized headline, clear CTAs, real interactive switcher */}
      <section
        ref={heroRef}
        className="relative flex min-h-[100svh] w-full flex-col justify-between overflow-hidden bg-[#211D18] text-[#FDFBF7]"
      >
        {/* Overscaled parallax container prevents any top edge gap during scroll */}
        <div
          ref={heroBgRef}
          aria-hidden="true"
          className="pointer-events-none absolute -inset-y-[10%] inset-x-0 will-change-transform"
        >
          <Image
            src="/hero-paperwork.webp"
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(24,19,15,0.72)_0%,rgba(24,19,15,0.62)_46%,rgba(24,19,15,0.76)_100%)]" />
        </div>

        <div className="h-[72px] shrink-0" />

        {/* Center hero stack */}
        <div className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-1 flex-col justify-center px-5 py-10 md:px-8">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-8">
              <div className="mb-5 inline-flex items-center overflow-hidden rounded-[2px] bg-[#FDFBF7]/15 backdrop-blur-sm">
                <span className="px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#FDFBF7]/95">
                  ↳ Documents →
                </span>
                <span className="bg-[#B43628] px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#FDFBF7]">
                  {activeDoc.switcherLabel}
                </span>
              </div>

              <h1 className="max-w-[760px] text-[clamp(2.45rem,5.4vw,4.5rem)] font-semibold leading-[1.04] tracking-[-0.035em] text-[#FDFBF7]">
                Turn pending paperwork into closed tasks.
              </h1>

              <p className="mt-4 text-[16px] font-medium text-[#F3EEE4]/95">
                अटका कागज़, एक्शन में।
              </p>

              <p className="mt-2 max-w-[600px] text-[15px] leading-[1.6] text-[#F3EEE4]/90 md:text-[16px]">
                Built for students, elderly citizens, and families who keep
                putting off fee circulars, electricity bills, and insurance
                renewals — so pending paperwork becomes a clear, closed task.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => openAuth("signup")}
                  className="inline-flex h-11 items-center gap-2 rounded-[2px] bg-[#FDFBF7] px-5 text-[13px] font-semibold text-[#181512] transition-colors hover:bg-[#F3EEE4] cursor-pointer"
                >
                  <span>{user ? "Explore demo docs" : "Get started"}</span>
                  <span aria-hidden="true">↗</span>
                </button>
                <a
                  href="#how-it-works"
                  className="inline-flex h-11 items-center rounded-[2px] border border-[#FDFBF7]/45 px-5 text-[13px] font-semibold text-[#FDFBF7] transition-colors hover:bg-[#FDFBF7]/10"
                >
                  How it works
                </a>
              </div>

              {errorInfo?.source === "hero" && (
                <p
                  role="alert"
                  className="mt-3 text-[14px] text-[#FECACA]"
                >
                  {errorInfo.message}
                </p>
              )}
            </div>

            {/* Active real document sheet visually responds when switcher cycles */}
            <div className="hidden lg:col-span-4 lg:flex lg:justify-end">
              <div
                key={activeDoc.id}
                className="sheet-settle w-[260px] rounded-[2px] bg-[#FDFBF7] p-2.5 shadow-[0_24px_48px_rgba(12,9,6,0.45)]"
              >
                <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.06em] text-[#575046]">
                  <span>{activeDoc.languageTag}</span>
                  <span>Demo</span>
                </div>
                <div className="relative aspect-[794/1040] w-full overflow-hidden border border-[#E0D8CB] bg-white">
                  <Image
                    src={activeDoc.previewImage}
                    alt={`${activeDoc.title} preview`}
                    fill
                    sizes="260px"
                    className="object-contain object-top"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom switcher sits cleanly ABOVE the hairline thesis band (zero overlap) */}
        <div className="relative z-10 w-full">
          <div className="mx-auto flex max-w-[1280px] justify-center px-5 pb-5 md:px-8">
            <div
              role="group"
              aria-label="Preview document type"
              className="flex h-10 w-full max-w-[290px] items-stretch rounded-[2px] border border-[#FDFBF7]/25 bg-[#181512]/78 backdrop-blur-md"
            >
              <button
                type="button"
                onClick={() => handleCycle(-1)}
                aria-label="Previous document type"
                className="flex w-10 items-center justify-center border-r border-[#FDFBF7]/20 text-[14px] text-[#FDFBF7]/90 transition-colors hover:bg-[#FDFBF7]/10 cursor-pointer"
              >
                ←
              </button>
              <span className="flex flex-1 items-center justify-center px-2 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#FDFBF7]">
                {activeDoc.switcherLabel}
              </span>
              <button
                type="button"
                onClick={() => handleCycle(1)}
                aria-label="Next document type"
                className="flex w-10 items-center justify-center border-l border-[#FDFBF7]/20 text-[14px] text-[#FDFBF7]/90 transition-colors hover:bg-[#FDFBF7]/10 cursor-pointer"
              >
                →
              </button>
            </div>
          </div>

          <div className="border-t border-[#FDFBF7]/25 bg-[#181512]/45 backdrop-blur-xs">
            <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-2 px-5 py-4 md:grid-cols-12 md:items-center md:px-8">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#F3EEE4]/85 md:col-span-4">
                {activeDoc.shortLabel}
              </p>
              <p className="text-[14px] leading-[1.5] text-[#FDFBF7]/95 md:col-span-8 md:pr-36 md:text-right">
                {activeDoc.heroSummary}
              </p>
            </div>
          </div>
        </div>
      </section>

      <main>
        {/* SUPPORTED DOCUMENTS — always visible by default (opacity: 1), whole card clickable */}
        <section
          id="supported-docs"
          className="w-full bg-[#FDFBF7] py-16 md:py-24"
        >
          <div className="mx-auto max-w-[1280px] px-5 md:px-8">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#575046]">
              Supported documents
            </p>
            <h2 className="mt-3 max-w-[920px] text-[clamp(2rem,4.4vw,3.4rem)] font-semibold leading-[1.06] tracking-[-0.03em] text-[#181512]">
              Three everyday documents.{" "}
              <span className="text-[#B43628]">Zero</span> guesswork.
            </h2>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {DEMO_DOCS.map((doc) => {
                const isSelected = doc.id === activeDoc.id;
                const isThisLoading = loadingDoc === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    disabled={isLoadingAny}
                    onClick={() => handleTryDemo(doc, `card-${doc.id}`, "demo")}
                    className={`group flex h-full flex-col rounded-[2px] border p-5 text-left transition-colors disabled:opacity-70 cursor-pointer ${
                      isSelected
                        ? "border-[#181512] bg-[#F3EEE4]"
                        : "border-[#E0D8CB] bg-[#FDFBF7] hover:border-[#181512]/50"
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-[#575046]">
                      <span>{doc.languageTag}</span>
                      <span>{isSelected ? "Selected" : "Demo"}</span>
                    </div>

                    <div className="relative mt-4 aspect-[4/3] w-full overflow-hidden rounded-[2px] border border-[#E0D8CB] bg-white">
                      <Image
                        src={doc.previewImage}
                        alt={`${doc.title} thumbnail`}
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-contain object-top p-1"
                      />
                    </div>

                    <h3 className="mt-5 text-[18px] font-semibold tracking-[-0.015em] text-[#181512]">
                      {doc.shortLabel}
                    </h3>
                    <p className="mt-1.5 text-[14px] leading-[1.5] text-[#575046]">
                      {doc.anomalySentence}
                    </p>

                    <span className="mt-auto pt-5 inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#181512]">
                      <span>
                        {isThisLoading ? "Loading…" : "Open verified task"}
                      </span>
                      <span
                        aria-hidden="true"
                        className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      >
                        ↗
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {errorInfo?.source.startsWith("card-") && (
              <p role="alert" className="mt-4 text-[14px] font-medium text-[#B43628]">
                {errorInfo.message}
              </p>
            )}
          </div>
        </section>

        {/* DEMO — plain-language Verified task card + zoomable evidence document with real highlight boxes */}
        <section
          id="demo"
          className="w-full border-t border-[#E0D8CB] bg-[#F3EEE4] py-16 md:py-24"
        >
          <div className="mx-auto max-w-[1280px] px-5 md:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#575046]">
                  See it work
                </p>
                <h2 className="mt-2 text-[clamp(1.75rem,3.4vw,2.6rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-[#181512]">
                  Verified task view
                </h2>
              </div>

              <div className="flex flex-wrap gap-2">
                {visibleUploads.map((u) => {
                  const selected = uploadedDoc?.id === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setActiveSource({ kind: "upload", uploadId: u.id })}
                      className={`h-9 max-w-[220px] truncate rounded-[2px] border px-3 text-[12px] font-medium transition-colors cursor-pointer ${
                        selected
                          ? "border-[#B43628] bg-[#B43628] text-[#FDFBF7]"
                          : "border-[#B43628]/50 bg-[#FDFBF7] text-[#B43628] hover:border-[#B43628]"
                      }`}
                      title={u.filename}
                    >
                      {u.filename}
                    </button>
                  );
                })}
                {uploadedDoc && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveUpload(uploadedDoc.id)}
                    className="h-9 rounded-[2px] border border-[#C7BDAE] bg-[#FDFBF7] px-3 text-[12px] font-medium text-[#575046] hover:border-[#B43628] hover:text-[#B43628] cursor-pointer"
                  >
                    Remove upload
                  </button>
                )}
                {DEMO_DOCS.map((doc) => {
                  const selected = !uploadedDoc && doc.id === activeDoc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      disabled={isLoadingAny}
                      onClick={() => {
                        void handleTryDemo(doc, "demo-tabs");
                      }}
                      className={`h-9 rounded-[2px] border px-3 text-[12px] font-medium transition-colors disabled:opacity-60 cursor-pointer ${
                        selected
                          ? "border-[#181512] bg-[#181512] text-[#FDFBF7]"
                          : "border-[#C7BDAE] bg-[#FDFBF7] text-[#181512] hover:border-[#181512]"
                      }`}
                    >
                      {doc.switcherLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {errorInfo?.source === "demo-tabs" && (
              <p role="alert" className="mt-4 text-[14px] font-medium text-[#B43628]">
                {errorInfo.message}
              </p>
            )}

            <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
              {/* Evidence document preview — single clean frame, full aspect, real highlight boxes, zoomable */}
              <div className="lg:col-span-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate font-mono text-[11px] uppercase tracking-[0.06em] text-[#575046]">
                    {viewEntity}
                  </span>
                  <div className="flex items-center gap-3">
                    {highlightBoxes.length > 0 && (!uploadedDoc || !uploadedIsPdf) && (
                      <button
                        type="button"
                        onClick={() => setShowHighlights((v) => !v)}
                        className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#181512] underline underline-offset-4 cursor-pointer"
                      >
                        {showHighlights ? "Hide highlights" : "Show highlights"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setZoomOpen(true)}
                      className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#181512] underline underline-offset-4 cursor-pointer"
                    >
                      Zoom document
                    </button>
                  </div>
                </div>

                {uploadedDoc && uploadedIsPdf && uploadedFileUrl ? (
                  <div className="overflow-hidden rounded-[2px] border border-[#C7BDAE] bg-white">
                    <div className="flex items-center justify-between border-b border-[#E0D8CB] bg-[#FDFBF7] px-3 py-2 text-[12px] text-[#575046]">
                      <span className="truncate font-medium text-[#181512]">
                        {uploadedDoc.filename}
                      </span>
                      <a
                        href={uploadedFileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 font-medium text-[#B43628] underline underline-offset-2"
                      >
                        Open PDF ↗
                      </a>
                    </div>
                    <iframe
                      src={`${uploadedFileUrl}#view=FitH`}
                      title={`${uploadedDoc.filename} preview`}
                      className="h-[680px] w-full bg-white"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setZoomOpen(true)}
                    aria-label={`Zoom ${viewTitle}`}
                    className="relative block aspect-[794/1123] w-full overflow-hidden rounded-[2px] border border-[#C7BDAE] bg-white text-left cursor-zoom-in"
                  >
                    <Image
                      src={uploadedFileUrl ?? activeDoc.previewImage}
                      alt={`${viewTitle} evidence document`}
                      fill
                      unoptimized={Boolean(uploadedFileUrl)}
                      sizes="(max-width: 1024px) 100vw, 50vw"
                      className="object-contain object-top"
                    />
                    {showHighlights &&
                      highlightBoxes.map((box) => {
                        const [x1, y1, x2, y2] = box.bbox;
                        return (
                          <span
                            key={box.key}
                            style={{
                              left: `${x1 * 100}%`,
                              top: `${y1 * 100}%`,
                              width: `${(x2 - x1) * 100}%`,
                              height: `${(y2 - y1) * 100}%`,
                            }}
                            className="pointer-events-none absolute border-2 border-[#B43628] bg-[#B43628]/10"
                          >
                            <span
                              className={`absolute -top-5 whitespace-nowrap bg-[#B43628] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.05em] text-white ${
                                x1 > 0.62 ? "right-0" : "left-0"
                              }`}
                            >
                              {box.label}
                            </span>
                          </span>
                        );
                      })}
                  </button>
                )}
              </div>

              {/* Plain-language Verified task card (or clear empty state before first load) */}
              <div className="lg:col-span-6">
                {!uploadedDoc && !activeResult ? (
                  <div className="rounded-[2px] border border-[#C7BDAE] bg-[#FDFBF7] p-7">
                    <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#575046]">
                      Ready to verify
                    </p>
                    <h3 className="mt-2 text-[20px] font-semibold tracking-[-0.02em] text-[#181512]">
                      {activeDoc.title}
                    </h3>
                    <p className="mt-2 text-[15px] leading-[1.6] text-[#575046]">
                      Run the demo to populate the verified task card, anomaly
                      sentence, next action, and source highlights on the
                      document.
                    </p>
                    <button
                      type="button"
                      disabled={isLoadingAny}
                      onClick={() => handleTryDemo(activeDoc, "demo-empty")}
                      className="mt-6 inline-flex h-11 items-center gap-2 rounded-[2px] bg-[#181512] px-5 text-[13px] font-semibold text-[#FDFBF7] transition-colors hover:bg-[#2F2923] disabled:opacity-60 cursor-pointer"
                    >
                      <span>
                        {loadingDoc === activeDoc.id
                          ? "Loading task…"
                          : "Load verified task"}
                      </span>
                      <span aria-hidden="true">↗</span>
                    </button>
                    {errorInfo?.source === "demo-empty" && (
                      <p role="alert" className="mt-3 text-[14px] text-[#B43628]">
                        {errorInfo.message}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="sheet-settle rounded-[2px] border border-[#181512] bg-[#FDFBF7] p-7">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E0D8CB] pb-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#575046]">
                          {uploadedDoc ? "Uploaded document" : "Demo · Verified task"}
                        </p>
                        <span className="rounded-[2px] border border-[#C7BDAE] bg-[#F3EEE4] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-[#181512]">
                          Document AI
                        </span>
                      </div>
                      <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#B43628]">
                        {uploadedDoc && uploadedDoc.analysis.anomalies.length === 0
                          ? "Ready to review"
                          : "Needs attention"}
                      </span>
                    </div>

                    <h3 className="mt-4 text-[22px] font-semibold leading-[1.2] tracking-[-0.02em] text-[#181512]">
                      {viewTitle}
                    </h3>

                    <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-[#E0D8CB] py-4">
                      <div>
                        <dt className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#575046]">
                          {uploadedDoc ? "Deadline" : activeDoc.keyDateLabel}
                        </dt>
                        <dd className="mt-1 text-[16px] font-semibold text-[#181512]">
                          {deadlineValue}
                        </dd>
                        {deadlineUrgency && (
                          <dd
                            className={`mt-1 font-mono text-[11px] uppercase tracking-[0.05em] ${
                              deadlineUrgency.urgent
                                ? "font-semibold text-[#B43628]"
                                : "text-[#575046]"
                            }`}
                          >
                            {deadlineUrgency.label}
                          </dd>
                        )}
                      </div>
                      <div>
                        <dt className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#575046]">
                          {uploadedDoc ? "Amount" : activeDoc.keyAmountLabel}
                        </dt>
                        <dd className="mt-1 text-[16px] font-semibold text-[#181512]">
                          {amountValue}
                        </dd>
                      </div>
                    </dl>

                    {uploadedDoc && uploadedDoc.analysis.low_confidence_fields.length > 0 && (
                      <p className="mt-4 rounded-[2px] border border-[#B43628]/40 bg-[#B43628]/5 px-3 py-2 text-[13.5px] text-[#181512]">
                        Please double-check{" "}
                        {uploadedDoc.analysis.low_confidence_fields
                          .map((f) => f.field.replace(/_/g, " "))
                          .join(", ")}{" "}
                        against your original document.
                      </p>
                    )}

                    <div className="mt-5">
                      <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#B43628]">
                        Issue flagged
                      </p>
                      <p className="mt-1.5 text-[15px] leading-[1.55] text-[#181512]">
                        {anomalySentence}
                      </p>
                    </div>

                    <div className="mt-5">
                      <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#575046]">
                        Next action (first small step)
                      </p>
                      <p className="mt-1.5 text-[15px] leading-[1.55] text-[#181512]">
                        {viewNextAction}
                      </p>
                    </div>

                    {requiredDocs.length > 0 && (
                      <div className="mt-5">
                        <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#575046]">
                          What to keep ready
                        </p>
                        <ul className="mt-2 space-y-1.5 text-[14.5px] leading-[1.5] text-[#181512]">
                          {requiredDocs.map((item) => (
                            <li key={item} className="flex items-start gap-2">
                              <span
                                aria-hidden="true"
                                className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[#B43628]"
                              />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {officeContact && (
                      <div className="mt-5">
                        <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#575046]">
                          Who to ask
                        </p>
                        <p className="mt-1 text-[14px] leading-[1.5] text-[#575046]">
                          {officeContact}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <VoiceBriefSlot
                  docType={uploadedDoc ? uploadedDoc.doc_type : activeDoc.id}
                  uploadedDocId={uploadedDoc?.id ?? null}
                />

                <WebContextCard
                  docTitle={uploadedDoc ? uploadedDoc.filename : activeDoc.title}
                  loading={webLoadingKey === webKey}
                  result={activeWebContext}
                  error={activeWebError || null}
                  onFetch={(refresh) => void handleFetchWebContext(refresh)}
                />
              </div>
            </div>
          </div>
        </section>

        {/* UPLOAD — real working file input + clear trust & privacy note */}
        <section
          id="upload"
          className="w-full border-t border-[#E0D8CB] bg-[#FDFBF7] py-16 md:py-24"
        >
          <div className="mx-auto max-w-[1280px] px-5 md:px-8">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#575046]">
                  Upload &amp; privacy
                </p>
                <h2 className="mt-2 text-[clamp(1.75rem,3.4vw,2.6rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-[#181512]">
                  Bring your own document
                </h2>
                <p className="mt-3 text-[15px] leading-[1.6] text-[#575046]">
                  We only support college fee circulars, electricity bills, and
                  insurance renewal notices. Deadlines are never guessed, and
                  nothing is paid or submitted automatically.
                </p>
              </div>

              <div className="lg:col-span-7">
                <label
                  htmlFor="k2a-file-input"
                  className="flex cursor-pointer flex-col items-start rounded-[2px] border border-dashed border-[#8E8477] bg-[#F3EEE4] p-8 transition-colors hover:border-[#181512]"
                >
                  <span className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#575046]">
                    PDF, JPG, or PNG
                  </span>
                  <span className="mt-2 text-[17px] font-semibold text-[#181512]">
                    Choose a document from your device
                  </span>
                  <span className="mt-1 text-[14px] text-[#575046]">
                    Read with Sarvam Document AI on the server. Cached locally by
                    file hash so repeated uploads are instant.
                  </span>
                  <input
                    id="k2a-file-input"
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                  <span className="mt-5 inline-flex h-10 items-center rounded-[2px] bg-[#181512] px-4 text-[12px] font-semibold text-[#FDFBF7]">
                    Select file
                  </span>
                </label>

                {selectedFile && (
                  <div
                    role="status"
                    className="mt-4 rounded-[2px] border border-[#C7BDAE] bg-white p-5 text-[14px] text-[#181512]"
                  >
                    <p className="font-semibold">
                      Selected: {selectedFile.name}{" "}
                      <span className="font-normal text-[#575046]">
                        ({selectedFile.sizeKb})
                      </span>
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {DEMO_DOCS.map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => setUploadDocType(doc.id)}
                          className={`h-8 rounded-[2px] border px-2.5 text-[12px] font-medium cursor-pointer ${
                            uploadDocType === doc.id
                              ? "border-[#181512] bg-[#181512] text-[#FDFBF7]"
                              : "border-[#C7BDAE] bg-[#FDFBF7] text-[#181512] hover:border-[#181512]"
                          }`}
                        >
                          {doc.switcherLabel}
                        </button>
                      ))}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={uploadingDoc}
                        onClick={() => void handleUploadProcess()}
                        className="inline-flex h-10 items-center gap-2 rounded-[2px] bg-[#181512] px-4 text-[12px] font-semibold text-[#FDFBF7] transition-colors hover:bg-[#2F2923] disabled:opacity-60 cursor-pointer"
                      >
                        {uploadingDoc
                          ? "Reading with Sarvam Document AI…"
                          : "Read with Sarvam AI ↗"}
                      </button>
                      {uploadingDoc && (
                        <span className="text-[13px] text-[#575046]">
                          Usually takes 8–20 seconds.
                        </span>
                      )}
                    </div>

                    {uploadError && (
                      <p role="alert" className="mt-3 text-[13.5px] font-medium text-[#B43628]">
                        {uploadError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* CORE LOOP — clean 4-step product workflow */}
        <section
          id="how-it-works"
          className="w-full border-t border-[#E0D8CB] bg-[#F3EEE4] py-16 md:py-24"
        >
          <div className="mx-auto max-w-[1280px] px-5 md:px-8">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#575046]">
              How it works
            </p>
            <h2 className="mt-2 text-[clamp(1.75rem,3.4vw,2.6rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-[#181512]">
              Summary nahi deta. Kaam khatam karwata hai.
            </h2>

            <div className="mt-10 grid grid-cols-1 gap-8 border-t border-[#C7BDAE] pt-8 sm:grid-cols-2 lg:grid-cols-4">
              {LOOP_STEPS.map((step) => (
                <div key={step.num}>
                  <span className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#B43628]">
                    {step.num}
                  </span>
                  <h3 className="mt-2.5 text-[17px] font-semibold text-[#181512]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-[1.55] text-[#575046]">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 border-t border-[#E0D8CB] pt-6 text-[14px] text-[#575046] md:grid-cols-3">
              <p>
                <span className="font-semibold text-[#181512]">Source proof on every fact</span>{" "}
                — toggle highlights straight on the document.
              </p>
              <p>
                <span className="font-semibold text-[#181512]">Provable anomaly flags</span>{" "}
                — rule-based checks with evidence, never vague guesses.
              </p>
              <p>
                <span className="font-semibold text-[#181512]">Follow-through until closure</span>{" "}
                — checklist stays open until proof is attached.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* MINIMAL PRODUCT FOOTER */}
      <footer className="w-full border-t border-[#E0D8CB] bg-[#FDFBF7] py-10 pb-24 md:pb-10">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-5 text-[14px] text-[#575046] md:flex-row md:items-center md:justify-between md:px-8 md:pr-36">
          <div>
            <p className="font-semibold text-[#181512]">Kagaz2Action</p>
            <p className="mt-1">
              College fee circulars · Electricity bills · Insurance renewal
              notices
            </p>
          </div>
          <p className="text-[13px] md:text-right">
            No auto-payment. No auto-submission. Demo view uses synthetic data.
          </p>
        </div>
      </footer>

      {/* Document zoom modal */}
      {zoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${viewTitle} enlarged view`}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#181512]/80 p-4"
          onClick={() => setZoomOpen(false)}
        >
          <div
            data-lenis-prevent
            className="relative max-h-[92vh] w-full max-w-[880px] overflow-auto rounded-[2px] bg-[#FDFBF7] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="truncate text-[14px] font-semibold text-[#181512]">
                {uploadedDoc ? uploadedDoc.filename : activeDoc.title}
              </p>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="shrink-0 rounded-[2px] border border-[#C7BDAE] px-3 py-1 text-[12px] font-medium text-[#181512] hover:border-[#181512] cursor-pointer"
              >
                Close
              </button>
            </div>
            {uploadedDoc && uploadedIsPdf && uploadedFileUrl ? (
              <iframe
                src={`${uploadedFileUrl}#view=FitH`}
                title={`${uploadedDoc.filename} enlarged preview`}
                className="h-[78vh] w-full border border-[#E0D8CB] bg-white"
              />
            ) : (
              <img
                src={uploadedFileUrl ?? activeDoc.previewImage}
                alt={uploadedDoc ? uploadedDoc.filename : activeDoc.title}
                className="h-auto w-full border border-[#E0D8CB] bg-white"
              />
            )}
          </div>
        </div>
      )}
      {/* Sign in / Sign up modal with role details & judge demo option */}
      <AuthModal
        open={authOpen}
        initialMode={authMode}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(signedUser, openDemoDoc) => {
          setUser(signedUser);
          if (openDemoDoc) {
            const target = DEMO_DOCS.find((d) => d.id === openDemoDoc);
            if (target) {
              void handleTryDemo(target, "auth-demo", "demo");
            }
          }
        }}
        onLaunchJudgeDemo={(doc) => {
          void handleTryDemo(doc, "auth-demo", "demo");
        }}
      />
      {/* Cozy floating document assistant */}
      <DocumentChat
        activeDoc={activeDoc}
        ownerScope={user ? `u:${user.id}` : "guest"}
        hasWebContext={Boolean(activeWebContext && activeWebContext.findings.length > 0)}
        uploadedDoc={
          uploadedDoc
            ? {
                id: uploadedDoc.id,
                filename: uploadedDoc.filename,
                docType: uploadedDoc.doc_type,
                title: uploadedDoc.analysis.title,
                anomalySentence: uploadedDoc.analysis.anomaly_sentence,
                nextAction: uploadedDoc.analysis.next_action,
              }
            : null
        }
      />
    </div>
  );
}
