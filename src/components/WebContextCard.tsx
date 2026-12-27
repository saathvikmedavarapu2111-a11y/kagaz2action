"use client";

import type { WebContextResult } from "@/lib/web-context/types";

interface WebContextCardProps {
  docTitle: string;
  loading: boolean;
  result: WebContextResult | null;
  error: string | null;
  onFetch: (refresh?: boolean) => void;
}

export function WebContextCard({
  docTitle,
  loading,
  result,
  error,
  onFetch,
}: WebContextCardProps) {
  return (
    <div className="mt-5 rounded-[2px] border border-[#C7BDAE] bg-[#FDFBF7] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E0D8CB] pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#575046]">
              Web context
            </p>
            {result && (result.status === "ok" || result.queries.length > 0) && (
              <span className="rounded-[2px] border border-[#C7BDAE] bg-[#F3EEE4] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-[#181512]">
                Sarvam 105B
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[14px] font-medium text-[#181512]">
            Official guidance for this document
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => onFetch(Boolean(result))}
          className="inline-flex h-8 shrink-0 items-center rounded-[2px] border border-[#181512] bg-[#FDFBF7] px-3 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#181512] transition-colors hover:bg-[#181512] hover:text-[#FDFBF7] disabled:opacity-60 cursor-pointer"
        >
          {loading
            ? "Checking…"
            : result
              ? "Refresh"
              : "Check official web"}
        </button>
      </div>

      {/* Idle state */}
      {!loading && !result && !error && (
        <p className="mt-4 text-[14px] leading-[1.55] text-[#575046]">
          Search official portals for{" "}
          <span className="font-medium text-[#181512]">{docTitle}</span> using
          privacy-safe queries only — no names, account IDs, policy numbers, or
          exact amounts are ever searched.
        </p>
      )}

      {/* Loading state */}
      {loading && (
        <div role="status" className="mt-4 flex items-center gap-2.5 text-[14px] text-[#575046]">
          <span className="inline-block h-2 w-2 rounded-full bg-[#B43628] animate-pulse" />
          <span>Generating privacy-safe queries and checking official sources…</span>
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div role="alert" className="mt-4 border-l-2 border-[#B43628] pl-3">
          <p className="text-[14px] text-[#181512]">{error}</p>
          <button
            type="button"
            onClick={() => onFetch(true)}
            className="mt-2 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#B43628] underline underline-offset-4 cursor-pointer"
          >
            Try again
          </button>
        </div>
      )}

      {/* Unavailable state — plain language, zero env var names or setup jargon */}
      {!loading && result?.status === "setup_required" && (
        <div className="mt-4 space-y-3">
          <div className="rounded-[2px] border border-[#C7BDAE] bg-[#F3EEE4] p-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#B43628]">
              Web lookup unavailable
            </p>
            <p className="mt-1.5 text-[14px] leading-[1.55] text-[#181512]">
              Official web lookup isn&apos;t available right now. Check the
              highlighted source details on your document above, or try again in
              a moment.
            </p>
          </div>

          {result.queries.length > 0 && (
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#575046]">
                Privacy-safe search queries prepared
              </p>
              <ul className="mt-2 space-y-1.5">
                {result.queries.map((q) => (
                  <li
                    key={q}
                    className="rounded-[2px] border border-[#E0D8CB] bg-[#F3EEE4]/60 px-3 py-1.5 font-mono text-[11.5px] text-[#181512]"
                  >
                    {q}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Empty verified results */}
      {!loading && result?.status === "empty" && (
        <div className="mt-4 space-y-2">
          <p className="text-[14px] font-medium text-[#181512]">
            No verified official web context found yet.
          </p>
          {result.fetched_at_ist && (
            <p className="font-mono text-[11px] text-[#575046]">
              Checked {result.fetched_at_ist}
            </p>
          )}
        </div>
      )}

      {/* API error returned inside result envelope */}
      {!loading && result?.status === "error" && (
        <div role="alert" className="mt-4 border-l-2 border-[#B43628] pl-3">
          <p className="text-[14px] text-[#181512]">
            Could not fetch official sources right now. Please try again in a
            moment.
          </p>
          <button
            type="button"
            onClick={() => onFetch(true)}
            className="mt-2 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#B43628] underline underline-offset-4 cursor-pointer"
          >
            Try again
          </button>
        </div>
      )}

      {/* Real verified official findings */}
      {!loading && result?.status === "ok" && (
        <div className="mt-4 space-y-4">
          {result.conflicts.length > 0 && (
            <div className="space-y-2 rounded-[2px] border border-[#B43628] bg-[#B43628]/5 p-4">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#B43628]">
                Conflict detected — confirm before acting
              </p>
              {result.conflicts.map((c, idx) => (
                <p key={idx} className="text-[14px] leading-[1.5] text-[#181512]">
                  {c.message}{" "}
                  <a
                    href={c.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium underline underline-offset-4"
                  >
                    Open source ↗
                  </a>
                </p>
              ))}
            </div>
          )}

          <ul className="space-y-3">
            {result.findings.map((item) => (
              <li
                key={item.id}
                className="rounded-[2px] border border-[#E0D8CB] bg-[#F3EEE4]/45 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.06em] text-[#575046]">
                  <span className="rounded-[2px] bg-[#181512] px-1.5 py-0.5 text-[#FDFBF7]">
                    From the web
                  </span>
                  <span>{item.source_type}</span>
                </div>

                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 block text-[15px] font-semibold leading-[1.35] text-[#181512] underline decoration-[#C7BDAE] underline-offset-4 hover:decoration-[#181512]"
                >
                  {item.title} ↗
                </a>

                <p className="mt-1.5 text-[14px] leading-[1.55] text-[#575046]">
                  {item.summary}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] text-[#575046]">
                  <span>{item.domain}</span>
                  <span>·</span>
                  <span>Fetched {item.fetched_at_ist}</span>
                  {result.cached && (
                    <>
                      <span>·</span>
                      <span>Cached</span>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
