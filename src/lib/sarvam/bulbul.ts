import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DocumentAnalysis } from "@/lib/rules/analyze";
import { callSarvamChat, getSarvamApiKey, SarvamApiError } from "./chat";

export type BulbulLanguageCode = "en-IN" | "hi-IN" | "te-IN" | "ta-IN" | "kn-IN";

export interface BulbulLanguageConfig {
  code: BulbulLanguageCode;
  label: string;
  nativeLabel: string;
  speaker: string;
}

export const BULBUL_MODEL = "bulbul:v4-flash";
export const MAX_TTS_CHARS = 1000;

const TTS_CACHE_DIR = path.join(process.cwd(), ".data", "tts-cache");

/** Live-verified bulbul:v4-flash speakers (from Sarvam API response). */
export const BULBUL_LANGUAGES: readonly BulbulLanguageConfig[] = [
  {
    code: "en-IN",
    label: "English",
    nativeLabel: "English",
    speaker: "shubh_en_narration",
  },
  {
    code: "hi-IN",
    label: "Hindi",
    nativeLabel: "हिंदी",
    speaker: "shubh_enhi_ads",
  },
  {
    code: "te-IN",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    speaker: "kavitha_te_conversation",
  },
  {
    code: "ta-IN",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    speaker: "meenakshi_ta_narration",
  },
  {
    code: "kn-IN",
    label: "Kannada",
    nativeLabel: "ಕನ್ನಡ",
    speaker: "chaitra_kn_narration",
  },
] as const;

const LANG_MAP = new Map<string, BulbulLanguageConfig>(
  BULBUL_LANGUAGES.map((l) => [l.code, l])
);

export function getBulbulLanguageConfig(code: unknown): BulbulLanguageConfig | null {
  if (typeof code !== "string") return null;
  return LANG_MAP.get(code.trim()) ?? null;
}

export function validateVoiceText(raw: unknown): {
  ok: true;
  text: string;
} | {
  ok: false;
  error: string;
} {
  if (typeof raw !== "string") {
    return { ok: false, error: "Voice brief text must be a string." };
  }
  const cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) {
    return { ok: false, error: "Voice brief text cannot be empty." };
  }
  if (cleaned.length > MAX_TTS_CHARS) {
    return {
      ok: false,
      error: `Voice brief text exceeds ${MAX_TTS_CHARS} characters.`,
    };
  }
  return { ok: true, text: cleaned };
}

export function buildEnglishBriefScript(analysis: DocumentAnalysis): string {
  const shortTitle =
    analysis.doc_type === "college-fee-circular"
      ? "College Fee Circular"
      : analysis.doc_type === "utility-bill"
        ? "Electricity Bill"
        : "Insurance Renewal Notice";

  const parts: string[] = [
    `${shortTitle}.`,
    `Amount: ${analysis.amount_label}.`,
    analysis.deadline_iso
      ? `Deadline: ${analysis.deadline_label}.`
      : "No official deadline found.",
    analysis.anomalies.length > 0
      ? analysis.anomalies[0].message
      : "No obvious mismatch flagged.",
  ];
  const joined = parts.join(" ").replace(/\s+/g, " ").trim();
  return joined.length > MAX_TTS_CHARS
    ? `${joined.slice(0, MAX_TTS_CHARS - 1).trim()}…`
    : joined;
}

export function computeTtsCacheKey(
  language: BulbulLanguageCode,
  speaker: string,
  text: string
): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  return crypto
    .createHash("sha256")
    .update(`${BULBUL_MODEL}|${language}|${speaker}|${normalized}`)
    .digest("hex");
}

export function isValidWavBase64(b64: string): boolean {
  if (typeof b64 !== "string" || b64.length < 16) return false;
  try {
    const buf = Buffer.from(b64, "base64");
    return (
      buf.length >= 44 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WAVE"
    );
  } catch {
    return false;
  }
}

export async function localizeBriefScript(
  englishScript: string,
  lang: BulbulLanguageConfig
): Promise<string> {
  if (lang.code === "en-IN") return englishScript;

  const { content } = await callSarvamChat({
    temperature: 0.1,
    maxTokens: 2800,
    timeoutMs: 30000,
    messages: [
      {
        role: "system",
        content: [
          `Translate into natural spoken ${lang.label} (native script only).`,
          "Keep exact dates, numbers, and rupee amounts identical. Output ONLY the translation, nothing else.",
        ].join(" "),
      },
      { role: "user", content: englishScript },
    ],
  });

  const check = validateVoiceText(content);
  if (!check.ok) {
    throw new SarvamApiError(
      `Translated ${lang.label} brief was invalid: ${check.error}`,
      502
    );
  }
  return check.text;
}

export interface BulbulSynthResult {
  audioBase64: string;
  mimeType: "audio/wav";
  bytes: number;
  language: BulbulLanguageCode;
  label: string;
  speaker: string;
  model: string;
  script: string;
  cached: boolean;
}

interface TtsCacheEntry {
  audioBase64: string;
  bytes: number;
  language: BulbulLanguageCode;
  label: string;
  speaker: string;
  model: string;
  script: string;
  createdAt: string;
}

export async function synthesizeWithBulbul(
  lang: BulbulLanguageConfig,
  text: string
): Promise<BulbulSynthResult> {
  const valid = validateVoiceText(text);
  if (!valid.ok) {
    throw new SarvamApiError(valid.error, 400);
  }

  const cacheKey = computeTtsCacheKey(lang.code, lang.speaker, valid.text);
  const cachePath = path.join(TTS_CACHE_DIR, `${cacheKey}.json`);

  if (fs.existsSync(cachePath)) {
    try {
      const hit = JSON.parse(fs.readFileSync(cachePath, "utf8")) as TtsCacheEntry;
      if (hit && isValidWavBase64(hit.audioBase64)) {
        return {
          audioBase64: hit.audioBase64,
          mimeType: "audio/wav",
          bytes: hit.bytes,
          language: lang.code,
          label: lang.label,
          speaker: lang.speaker,
          model: BULBUL_MODEL,
          script: hit.script,
          cached: true,
        };
      }
    } catch {
      // Ignore corrupt cache file and re-synthesize
    }
  }

  const apiKey = getSarvamApiKey();
  let res: Response;
  try {
    res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: BULBUL_MODEL,
        inputs: [valid.text],
        target_language_code: lang.code,
        speaker: lang.speaker,
      }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "TimeoutError"
        ? "Bulbul voice brief timed out. Please try again."
        : "Could not reach Sarvam Bulbul TTS API.";
    throw new SarvamApiError(msg, 504);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    if (res.status === 401 || res.status === 403) {
      throw new SarvamApiError(
        "Sarvam authentication failed while generating voice brief.",
        res.status
      );
    }
    if (res.status === 402) {
      throw new SarvamApiError(
        "Sarvam credits are exhausted (HTTP 402) for voice brief generation.",
        402
      );
    }
    if (res.status === 429) {
      throw new SarvamApiError(
        "Sarvam TTS rate limit reached. Please retry in a moment.",
        429
      );
    }
    throw new SarvamApiError(
      `Sarvam Bulbul returned HTTP ${res.status}${body ? `: ${body.slice(0, 180)}` : ""}`,
      res.status
    );
  }

  const json = (await res.json()) as { audios?: string[] };
  const audioBase64 = json.audios?.[0] ?? "";
  if (!isValidWavBase64(audioBase64)) {
    throw new SarvamApiError(
      "Sarvam Bulbul did not return valid WAV audio.",
      502
    );
  }

  const bytes = Buffer.from(audioBase64, "base64").length;
  const entry: TtsCacheEntry = {
    audioBase64,
    bytes,
    language: lang.code,
    label: lang.label,
    speaker: lang.speaker,
    model: BULBUL_MODEL,
    script: valid.text,
    createdAt: new Date().toISOString(),
  };

  fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify(entry) + "\n", "utf8");

  return {
    audioBase64,
    mimeType: "audio/wav",
    bytes,
    language: lang.code,
    label: lang.label,
    speaker: lang.speaker,
    model: BULBUL_MODEL,
    script: valid.text,
    cached: false,
  };
}
