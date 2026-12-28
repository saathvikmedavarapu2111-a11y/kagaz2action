import assert from "node:assert/strict";
import test from "node:test";
import { analyzeExtractedDocument } from "../src/lib/rules/analyze";
import {
  BULBUL_LANGUAGES,
  MAX_TTS_CHARS,
  buildEnglishBriefScript,
  computeTtsCacheKey,
  getBulbulLanguageConfig,
  isValidWavBase64,
  validateVoiceText,
} from "../src/lib/sarvam/bulbul";

test("adv [error]: rejects unsupported language codes and non-strings (AC4)", () => {
  for (const bad of ["fr-FR", "en-US", "xx-YY", "", "   ", null, undefined, 123, {}]) {
    assert.equal(getBulbulLanguageConfig(bad), null, `Expected null for ${String(bad)}`);
  }
  for (const valid of ["en-IN", "hi-IN", "te-IN", "ta-IN", "kn-IN"]) {
    const cfg = getBulbulLanguageConfig(valid);
    assert.ok(cfg, `Expected config for ${valid}`);
    assert.equal(cfg.code, valid);
    assert.ok(cfg.speaker.length > 0);
  }
});

test("adv [input]: empty, whitespace-only, non-string rejected; control chars stripped & Indic preserved (AC1, AC4)", () => {
  assert.equal(validateVoiceText("").ok, false);
  assert.equal(validateVoiceText("   \n\t  ").ok, false);
  assert.equal(validateVoiceText(null).ok, false);
  assert.equal(validateVoiceText(42).ok, false);

  const indicSamples = [
    "आपकी सेमेस्टर फीस ₹45,500 है।",
    "మీ సెమిస్టర్ ఫీజు ₹45,500.",
    "உங்கள் கட்டணம் ₹45,500.",
    "ನಿಮ್ಮ ಶುಲ್ಕ ₹45,500.",
  ];
  for (const s of indicSamples) {
    const r = validateVoiceText(`\u0000${s}\u0007`);
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.text, s);
    }
  }
});

test("adv [boundary]: text length exactly MAX_TTS_CHARS passes; MAX_TTS_CHARS + 1 fails (AC4)", () => {
  const atLimit = "a".repeat(MAX_TTS_CHARS);
  const overLimit = "a".repeat(MAX_TTS_CHARS + 1);
  assert.equal(validateVoiceText(atLimit).ok, true);
  assert.equal(validateVoiceText(overLimit).ok, false);
});

test("adv [error]: rejects invalid, truncated, or non-WAV base64 audio payloads (AC2)", () => {
  assert.equal(isValidWavBase64(""), false);
  assert.equal(isValidWavBase64("not-audio"), false);
  const fakeMp3 = Buffer.from("ID3\x04\x00" + "0".repeat(80)).toString("base64");
  assert.equal(isValidWavBase64(fakeMp3), false);

  const truncatedRiff = Buffer.from("RIFF1234WAVE").toString("base64");
  assert.equal(isValidWavBase64(truncatedRiff), false);

  const validHeader = Buffer.alloc(64);
  validHeader.write("RIFF", 0, "ascii");
  validHeader.write("WAVE", 8, "ascii");
  assert.equal(isValidWavBase64(validHeader.toString("base64")), true);
});

test("adv [regression]: grounded brief preserves exact ₹ amount & never invents missing deadline (AC1)", () => {
  const known = analyzeExtractedDocument(
    "college-fee-circular",
    {
      institution_name: "SVIT",
      circular_title: "Fee Circular",
      deadline_date: "2027-01-10",
      total_amount_inr: 45500,
      signature_present: false,
    },
    {}
  );
  const s1 = buildEnglishBriefScript(known);
  assert.match(s1, /₹45,500/);
  assert.match(s1, /10 Jan 2027/);

  const unknown = analyzeExtractedDocument(
    "college-fee-circular",
    {
      institution_name: "SVIT",
      circular_title: "Fee Circular",
      deadline_date: null,
      total_amount_inr: 12000,
      signature_present: true,
    },
    {}
  );
  const s2 = buildEnglishBriefScript(unknown);
  assert.match(s2, /No official deadline was found/i);
  assert.doesNotMatch(s2, /2027/);
});

test("adv [property/fuzz]: cache key invariant across whitespace & distinct per language (AC3)", () => {
  for (let i = 0; i < 50; i++) {
    const base = `Amount is ₹${1000 + i} due soon.`;
    const noisy = `   Amount   is \t ₹${1000 + i}\n  due   soon.  `;
    const lang = BULBUL_LANGUAGES[i % BULBUL_LANGUAGES.length];
    const otherLang = BULBUL_LANGUAGES[(i + 1) % BULBUL_LANGUAGES.length];

    const k1 = computeTtsCacheKey(lang.code, lang.speaker, base);
    const k2 = computeTtsCacheKey(lang.code, lang.speaker, noisy);
    const k3 = computeTtsCacheKey(otherLang.code, otherLang.speaker, base);

    assert.equal(k1, k2);
    assert.notEqual(k1, k3);
    assert.match(k1, /^[0-9a-f]{64}$/);
  }
});
