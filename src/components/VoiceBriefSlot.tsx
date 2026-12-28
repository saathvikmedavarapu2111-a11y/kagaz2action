"use client";

import { useEffect, useRef, useState } from "react";
import type { DocTypeId } from "@/lib/sarvam/types";

interface LanguageOption {
  code: "en-IN" | "hi-IN" | "te-IN" | "ta-IN" | "kn-IN";
  nativeLabel: string;
}

const LANGUAGES: readonly LanguageOption[] = [
  { code: "en-IN", nativeLabel: "English" },
  { code: "hi-IN", nativeLabel: "हिंदी" },
  { code: "te-IN", nativeLabel: "తెలుగు" },
  { code: "ta-IN", nativeLabel: "தமிழ்" },
  { code: "kn-IN", nativeLabel: "ಕನ್ನಡ" },
];

interface VoiceClip {
  audioUrl: string;
  script: string;
  cached: boolean;
}

interface VoiceBriefSlotProps {
  docType: DocTypeId;
  uploadedDocId?: string | null;
}

export function VoiceBriefSlot({
  docType,
  uploadedDocId = null,
}: VoiceBriefSlotProps) {
  const [selectedLang, setSelectedLang] =
    useState<LanguageOption["code"]>("hi-IN");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clips, setClips] = useState<Record<string, VoiceClip>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const clipKey = `${uploadedDocId ? `up:${uploadedDocId}` : `demo:${docType}`}|${selectedLang}`;
  const activeClip = clips[clipKey] ?? null;

  useEffect(() => {
    setError(null);
  }, [clipKey]);

  const handlePlay = async () => {
    if (activeClip) {
      audioRef.current?.play().catch(() => {
        // User can press play directly on the native audio control
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/voice-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          uploadedDocId
            ? { uploadedDocId, language: selectedLang }
            : { docType, language: selectedLang }
        ),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        script?: string;
        cached?: boolean;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error ?? "Could not generate voice brief right now.");
      }

      const audioUrl = `data:${data.mimeType ?? "audio/wav"};base64,${data.audioBase64}`;
      setClips((prev) => ({
        ...prev,
        [clipKey]: {
          audioUrl,
          script: data.script ?? "",
          cached: Boolean(data.cached),
        },
      }));

      window.setTimeout(() => {
        audioRef.current?.play().catch(() => {
          // Native audio controls stay visible for manual play
        });
      }, 60);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not play voice brief. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-5 rounded-[2px] border border-[#E0D8CB] bg-[#F3EEE4] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#575046]">
            Voice brief
          </p>
          <span className="rounded-[2px] border border-[#C7BDAE] bg-[#FDFBF7] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-[#181512]">
            Bulbul
          </span>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void handlePlay()}
          className="inline-flex h-8 shrink-0 items-center rounded-[2px] bg-[#181512] px-3 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#FDFBF7] transition-colors hover:bg-[#2F2923] disabled:opacity-60 cursor-pointer"
        >
          {loading ? "Generating…" : activeClip ? "Replay brief" : "Play brief"}
        </button>
      </div>

      <div
        role="group"
        aria-label="Voice brief language"
        className="mt-3 flex flex-wrap gap-1.5"
      >
        {LANGUAGES.map((opt) => {
          const active = opt.code === selectedLang;
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => setSelectedLang(opt.code)}
              className={`h-7 rounded-[2px] border px-2.5 text-[12px] font-medium transition-colors cursor-pointer ${
                active
                  ? "border-[#181512] bg-[#181512] text-[#FDFBF7]"
                  : "border-[#C7BDAE] bg-[#FDFBF7] text-[#181512] hover:border-[#181512]"
              }`}
            >
              {opt.nativeLabel}
            </button>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-[13px] font-medium text-[#B43628]">
          {error}
        </p>
      )}

      {activeClip && (
        <div className="mt-3 space-y-2">
          <audio
            ref={audioRef}
            key={activeClip.audioUrl}
            controls
            src={activeClip.audioUrl}
            className="h-9 w-full"
          />
          {activeClip.script && (
            <p className="text-[13px] leading-[1.5] text-[#575046]">
              {activeClip.script}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
