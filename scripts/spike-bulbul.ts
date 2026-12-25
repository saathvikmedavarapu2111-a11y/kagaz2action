import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "demo-docs", "results", "audio");

const SAMPLES = [
  {
    lang: "hi-IN",
    label: "Hindi",
    speaker: "shubh_enhi_ads",
    text: "आपकी सेमेस्टर फीस ₹45,500 है। अंतिम तिथि 10 जनवरी 2027 है और हस्ताक्षर खाली हैं।",
  },
  {
    lang: "te-IN",
    label: "Telugu",
    speaker: "kavitha_te_conversation",
    text: "మీ సెమిస్టర్ ఫీజు ₹45,500. చివరి తేదీ 10 జనవరి 2027 మరియు సంతకం ఖాళీగా ఉంది.",
  },
];

function loadEnvLocalKey(): string | undefined {
  if (process.env.SARVAM_API_KEY) return process.env.SARVAM_API_KEY.trim();
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return undefined;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const match = line.trim().match(/^SARVAM_API_KEY=(.+)$/);
    if (match) {
      const val = match[1].trim().replace(/^["']|["']$/g, "");
      if (val && val !== "your_sarvam_api_subscription_key_here") return val;
    }
  }
  return undefined;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const apiKey = loadEnvLocalKey();

  if (!apiKey) {
    const report = {
      mode: "mock",
      _mock_notice:
        "SARVAM_API_KEY missing in .env.local — Bulbul TTS live audio test skipped.",
      endpoint: "POST https://api.sarvam.ai/text-to-speech",
      model: "bulbul:v4-flash",
      samples: SAMPLES.map((s) => ({
        language_code: s.lang,
        language: s.label,
        speaker: s.speaker,
        text: s.text,
        status: "pending_live_key",
      })),
      verify_checklist: [
        "Confirm bulbul:v4-flash accepts speaker IDs for both hi-IN and te-IN",
        "Check ₹45,500 and date pronunciation quality in Hindi and Telugu",
        "Keep only languages that sound clear in the MVP voice brief",
      ],
      checked_at: new Date().toISOString(),
    };
    const reportPath = path.join(OUT_DIR, "bulbul-report.json");
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n", "utf8");
    console.log(
      `[MOCK] Bulbul TTS test skipped (no SARVAM_API_KEY). Wrote ${path.relative(ROOT, reportPath)}`
    );
    return;
  }

  const results = [];
  for (const sample of SAMPLES) {
    const res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "bulbul:v4-flash",
        inputs: [sample.text],
        target_language_code: sample.lang,
        speaker: sample.speaker,
      }),
    });
    if (!res.ok) {
      results.push({
        language_code: sample.lang,
        language: sample.label,
        status: "error",
        http_status: res.status,
        error: await res.text(),
      });
      console.log(`[ERROR] Bulbul ${sample.label}: HTTP ${res.status}`);
      continue;
    }
    const json = (await res.json()) as { audios?: string[] };
    const b64 = json.audios?.[0];
    if (b64) {
      const wavPath = path.join(OUT_DIR, `sample-${sample.lang}.wav`);
      fs.writeFileSync(wavPath, Buffer.from(b64, "base64"));
      results.push({
        language_code: sample.lang,
        language: sample.label,
        status: "ok",
        file: path.relative(ROOT, wavPath),
        bytes: fs.statSync(wavPath).size,
      });
      console.log(`[LIVE] Saved ${path.relative(ROOT, wavPath)}`);
    } else {
      results.push({
        language_code: sample.lang,
        language: sample.label,
        status: "empty_audio",
      });
    }
  }

  const reportPath = path.join(OUT_DIR, "bulbul-report.json");
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ mode: "live", model: "bulbul:v4-flash", results }, null, 2) + "\n",
    "utf8"
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
