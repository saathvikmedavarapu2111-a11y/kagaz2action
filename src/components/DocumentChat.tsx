"use client";

import { useEffect, useRef, useState } from "react";
import type { DemoDocMeta } from "@/lib/demo-catalog";
import type { DocTypeId } from "@/lib/sarvam/types";
import type { AnswerSourceKind, ChatApiResponse } from "@/lib/web-context/types";

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sourceKind?: AnswerSourceKind;
  error?: boolean;
}

interface UploadedChatContext {
  id: string;
  filename: string;
  docType: DocTypeId;
  title: string;
  anomalySentence: string;
  nextAction: string;
}

interface DocumentChatProps {
  activeDoc: DemoDocMeta;
  hasWebContext: boolean;
  uploadedDoc?: UploadedChatContext | null;
  ownerScope?: string;
}

const CHAT_HEADERS: Record<DocTypeId, string> = {
  "college-fee-circular": "Ask about this fee circular",
  "utility-bill": "Ask about your electricity bill",
  "insurance-renewal": "Ask about this insurance renewal",
};

const SUGGESTIONS: Record<DocTypeId, string[]> = {
  "college-fee-circular": [
    "What is my deadline?",
    "How much do I need to pay?",
    "What documents are missing?",
    "What should I do next?",
  ],
  "utility-bill": [
    "What is my deadline?",
    "How much do I need to pay?",
    "How do I dispute this bill?",
    "Where can I pay or submit this?",
  ],
  "insurance-renewal": [
    "What is my deadline?",
    "How much do I need to pay?",
    "Why did the premium jump?",
    "What should I do next?",
  ],
};

const SOURCE_BADGES: Record<AnswerSourceKind, { label: string; tone: string }> = {
  document: {
    label: "From your document",
    tone: "bg-[#F3EEE4] text-[#181512] border-[#C7BDAE]",
  },
  official_web: {
    label: "From the official website",
    tone: "bg-[#181512] text-[#FDFBF7] border-[#181512]",
  },
  both: {
    label: "Document + official web",
    tone: "bg-[#F3EEE4] text-[#181512] border-[#181512]",
  },
  conflict: {
    label: "Sources conflict — confirm",
    tone: "bg-[#B43628]/10 text-[#B43628] border-[#B43628]",
  },
  unavailable: {
    label: "Not found in context",
    tone: "bg-[#FDFBF7] text-[#575046] border-[#C7BDAE]",
  },
};

function renderLinkedText(text: string) {
  // Parse safe [label](https://...) markdown links and bare https:// URLs
  const parts: React.ReactNode[] = [];
  const regex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)]+)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const label = match[1] ?? match[3];
    const href = match[2] ?? match[3];
    parts.push(
      <a
        key={`lnk-${keyIdx++}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-[#B43628] underline underline-offset-2 hover:text-[#181512]"
      >
        {label}
      </a>
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function ChatPaperIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 4H19V15.5H10.5L6.5 19.5V15.5H5V4Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <line
        x1="8.5"
        y1="8.5"
        x2="15.5"
        y2="8.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <line
        x1="8.5"
        y1="12"
        x2="13"
        y2="12"
        stroke="#B43628"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DocumentChat({
  activeDoc,
  hasWebContext,
  uploadedDoc = null,
  ownerScope = "guest",
}: DocumentChatProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [historyByKey, setHistoryByKey] = useState<
    Record<string, UiMessage[]>
  >({});

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const contextKey = uploadedDoc ? `up:${uploadedDoc.id}` : `demo:${activeDoc.id}`;
  const storageKey = `k2a_chat:${ownerScope}`;
  const effectiveDocType: DocTypeId = uploadedDoc ? uploadedDoc.docType : activeDoc.id;
  const headerTitle = uploadedDoc
    ? `Reading: ${uploadedDoc.filename}`
    : CHAT_HEADERS[activeDoc.id];
  const headerEyebrow = uploadedDoc
    ? "Your uploaded document · Sarvam 105B"
    : `${activeDoc.shortLabel} · Sarvam 105B`;
  const messages = historyByKey[contextKey] ?? [];

  // Load owner-scoped chat history when user/guest scope changes
  useEffect(() => {
    try {
      const store = ownerScope === "guest" ? window.sessionStorage : window.localStorage;
      const raw = store.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, UiMessage[]>;
        setHistoryByKey(parsed && typeof parsed === "object" ? parsed : {});
      } else {
        setHistoryByKey({});
      }
    } catch {
      setHistoryByKey({});
    }
    setLastFailedPrompt(null);
  }, [ownerScope, storageKey]);

  const persistHistory = (next: Record<string, UiMessage[]>) => {
    try {
      const store = ownerScope === "guest" ? window.sessionStorage : window.localStorage;
      store.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, sending, open, contextKey]);

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 140);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || sending) return;

    const key = contextKey;
    const userMsg: UiMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    const existing = historyByKey[key] ?? [];
    const nextHistory = [...existing.filter((m) => !m.error), userMsg];

    setHistoryByKey((prev) => ({ ...prev, [key]: nextHistory }));
    if (!textOverride) setInput("");
    setSending(true);
    setLastFailedPrompt(null);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          uploadedDoc
            ? {
                uploadedDocId: uploadedDoc.id,
                messages: nextHistory.map((m) => ({
                  role: m.role,
                  content: m.content,
                })),
              }
            : {
                doc: activeDoc.id,
                messages: nextHistory.map((m) => ({
                  role: m.role,
                  content: m.content,
                })),
                taskState: {
                  anomalySentence: activeDoc.anomalySentence,
                  nextAction: activeDoc.nextAction,
                },
              }
        ),
      });

      const data = (await res.json()) as Partial<ChatApiResponse> & {
        error?: string;
      };
      if (!res.ok || !data.reply) {
        throw new Error(data.error ?? "Could not get an answer right now.");
      }

      const botMsg: UiMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: data.reply,
        sourceKind: data.source_kind ?? "document",
      };
      setHistoryByKey((prev) => {
        const next = {
          ...prev,
          [key]: [...nextHistory, botMsg],
        };
        persistHistory(next);
        return next;
      });
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Something went wrong. Please retry.";
      setLastFailedPrompt(trimmed);
      setHistoryByKey((prev) => ({
        ...prev,
        [key]: [
          ...nextHistory,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            content: errMsg,
            error: true,
          },
        ],
      }));
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const suggestions = SUGGESTIONS[effectiveDocType] ?? SUGGESTIONS["college-fee-circular"];

  return (
    <>
      {/* Subtle floating launcher matching warm ink aesthetic */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? "Close document assistant" : "Open document assistant"}
        className="fixed bottom-5 right-5 z-40 inline-flex h-11 items-center gap-2 rounded-[2px] border border-[#181512] bg-[#181512] px-4 text-[13px] font-medium text-[#FDFBF7] shadow-[0_10px_28px_rgba(24,21,18,0.22)] transition-transform duration-200 hover:-translate-y-0.5 hover:bg-[#2F2923] cursor-pointer"
      >
        <ChatPaperIcon />
        <span>{open ? "Close chat" : "Ask Kagaz"}</span>
      </button>

      {/* Backdrop on mobile bottom-sheet only */}
      {open && (
        <div
          aria-hidden="true"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-[#181512]/35 sm:hidden"
        />
      )}

      {/* Cozy floating panel on desktop, comfortable bottom sheet on mobile */}
      {open && (
        <aside
          role="dialog"
          aria-label={headerTitle}
          className="fixed inset-x-0 bottom-0 z-50 flex h-[84dvh] flex-col overflow-hidden rounded-t-[6px] border border-[#C7BDAE] bg-[#FDFBF7] shadow-[0_20px_60px_rgba(24,21,18,0.24)] sm:inset-x-auto sm:bottom-20 sm:right-5 sm:h-[580px] sm:max-h-[calc(100dvh-112px)] sm:w-[392px] sm:rounded-[3px]"
        >
          {/* Header with active document context */}
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E0D8CB] bg-[#F3EEE4] px-4 py-3.5">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[#575046]">
                {headerEyebrow}
              </p>
              <h3 className="mt-0.5 truncate text-[15px] font-semibold tracking-[-0.01em] text-[#181512]">
                {headerTitle}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Minimise chat"
              className="rounded-[2px] border border-[#C7BDAE] bg-[#FDFBF7] px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-[#181512] hover:border-[#181512] cursor-pointer"
            >
              Close
            </button>
          </div>

          {/* Messages scroll area */}
          <div
            data-lenis-prevent
            className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
          >
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="rounded-[3px] border border-[#E0D8CB] bg-[#F3EEE4]/65 p-3.5 text-[13.5px] leading-[1.55] text-[#181512]">
                  Namaste! I can answer questions strictly from{" "}
                  <span className="font-medium">
                    {uploadedDoc ? uploadedDoc.filename : `your ${activeDoc.shortLabel}`}
                  </span>
                  {hasWebContext ? " and the verified official web context" : ""}
                  . Ask in English, Hindi, Hinglish, or Telugu.
                </div>

                <div>
                  <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[#575046]">
                    Suggested questions
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {suggestions.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void sendMessage(q)}
                        className="rounded-[2px] border border-[#C7BDAE] bg-[#FDFBF7] px-2.5 py-1.5 text-left text-[12.5px] text-[#181512] transition-colors hover:border-[#181512] hover:bg-[#F3EEE4] cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  {msg.role === "assistant" && msg.sourceKind && !msg.error && (
                    <span
                      className={`mb-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.05em] ${
                        SOURCE_BADGES[msg.sourceKind].tone
                      }`}
                    >
                      {SOURCE_BADGES[msg.sourceKind].label}
                    </span>
                  )}

                  <div
                    className={`max-w-[88%] whitespace-pre-wrap rounded-[3px] px-3.5 py-2.5 text-[13.5px] leading-[1.55] ${
                      msg.role === "user"
                        ? "bg-[#181512] text-[#FDFBF7]"
                        : msg.error
                          ? "border border-[#B43628] bg-[#B43628]/5 text-[#B43628]"
                          : "border border-[#E0D8CB] bg-[#F3EEE4]/75 text-[#181512]"
                    }`}
                  >
                    {msg.role === "assistant" && !msg.error
                      ? renderLinkedText(msg.content)
                      : msg.content}
                  </div>

                  {msg.error && lastFailedPrompt && (
                    <button
                      type="button"
                      onClick={() => void sendMessage(lastFailedPrompt)}
                      className="mt-1.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#B43628] underline underline-offset-4 cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-start">
                <div
                  role="status"
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#E0D8CB] bg-[#F3EEE4]/75 px-3.5 py-2.5 text-[13px] text-[#575046]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#575046] animate-pulse" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#575046] animate-pulse [animation-delay:120ms]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#575046] animate-pulse [animation-delay:240ms]" />
                  <span className="ml-1 text-[12px]">Checking document…</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Comfortable mobile-safe input composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="shrink-0 border-t border-[#E0D8CB] bg-[#FDFBF7] px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask a question… (Enter to send)"
                aria-label="Message Kagaz"
                className="max-h-24 min-h-[40px] flex-1 resize-none rounded-[2px] border border-[#C7BDAE] bg-[#FDFBF7] px-3 py-2 text-[14px] leading-[1.4] text-[#181512] placeholder:text-[#575046]/70 focus:border-[#181512] focus-visible:outline-[#B43628]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex h-10 shrink-0 items-center rounded-[2px] bg-[#181512] px-3.5 text-[12px] font-semibold text-[#FDFBF7] transition-colors hover:bg-[#2F2923] disabled:opacity-45 cursor-pointer"
              >
                Send
              </button>
            </div>
          </form>
        </aside>
      )}
    </>
  );
}
