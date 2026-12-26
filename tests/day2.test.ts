import assert from "node:assert/strict";
import test from "node:test";
import { SarvamConfigError, getSarvamApiKey } from "../src/lib/sarvam/chat";
import { detectWebConflicts } from "../src/lib/web-context/conflicts";
import {
  extractSafeSearchFields,
  sanitizeQueries,
  validateSearchQuery,
} from "../src/lib/web-context/privacy";
import { rankSearchResults } from "../src/lib/web-context/ranking";
import {
  classifyAnswerSources,
  sanitizeHtmlToText,
} from "../src/lib/web-context/sanitize";
import type { WebContextFinding } from "../src/lib/web-context/types";

const UTILITY_DOC = {
  provider_name: "CITY POWER DISTRIBUTION",
  consumer_name: "A. Kumar",
  account_number: "104882736",
  bill_period: "Nov–Dec 2026",
  due_date: "2026-12-28",
  total_amount_inr: 2650,
  contact: "billing@citypower-demo.example · Helpline: 1800-000-2026",
};

const INSURANCE_DOC = {
  insurer_name: "SURAKSHA HEALTH INSURANCE",
  policy_holder_name: "R. Sharma",
  policy_number: "SH-8841207",
  policy_type: "Family Floater",
  renewal_due_date: "2027-01-02",
  premium_amount_inr: 18450,
  previous_premium_inr: 14200,
};

test("privacy filter blocks personal names, IDs, emails, phones, and exact amounts", () => {
  assert.equal(
    validateSearchQuery("City Power Distribution A. Kumar bill dispute", UTILITY_DOC).valid,
    false
  );
  assert.equal(
    validateSearchQuery("City Power account 104882736 portal", UTILITY_DOC).valid,
    false
  );
  assert.equal(
    validateSearchQuery("Suraksha Health SH-8841207 renewal", INSURANCE_DOC).valid,
    false
  );
  assert.equal(
    validateSearchQuery("contact billing@citypower-demo.example dispute", UTILITY_DOC).valid,
    false
  );
  assert.equal(
    validateSearchQuery("City Power bill ₹2,650 dispute process", UTILITY_DOC).valid,
    false
  );
  assert.equal(
    validateSearchQuery("City Power Distribution electricity bill dispute portal", UTILITY_DOC).valid,
    true
  );

  const safe = extractSafeSearchFields("utility-bill", UTILITY_DOC);
  assert.equal("consumer_name" in safe, false);
  assert.equal("account_number" in safe, false);
  assert.equal("total_amount_inr" in safe, false);
});

test("sanitizeQueries deduplicates and returns only privacy-safe queries", () => {
  const { accepted, rejected } = sanitizeQueries(
    [
      "City Power Distribution bill dispute portal",
      "CITY POWER DISTRIBUTION bill dispute portal",
      "A. Kumar 104882736 bill payment",
      "Suraksha Health Insurance renewal process India",
    ],
    UTILITY_DOC
  );
  assert.equal(accepted.length, 2);
  assert.equal(rejected.length, 1);
});

test("official-domain ranking prioritizes gov.in, ac.in, and org domains over blogs/news", () => {
  const ranked = rankSearchResults(
    [
      { url: "https://quora.com/how-to-pay-fee", title: "Quora thread" },
      { url: "https://exampleblog.com/fee-guide", title: "Random blog" },
      { url: "https://svit.ac.in/fee-circular", title: "SVIT Official" },
      { url: "https://scholarships.gov.in/portal", title: "National Scholarship Portal" },
      { url: "https://indiatoday.in/news/fees", title: "News article" },
    ],
    "Shree Vidya Institute of Technology"
  );

  assert.equal(ranked.length, 3);
  assert.equal(ranked[0].domain, "scholarships.gov.in");
  assert.equal(ranked[1].domain, "svit.ac.in");
  assert.equal(ranked[2].domain, "exampleblog.com");
});

test("sanitizeHtmlToText strips scripts, styles, and decodes INR symbol", () => {
  const clean = sanitizeHtmlToText(
    `<html><head><style>.a{color:red}</style><script>alert(1)</script></head><body><p>Last date 12 Jan 2027</p><p>Fee &#8377;45,500</p></body></html>`
  );
  assert.equal(clean.includes("alert"), false);
  assert.equal(clean.includes("color:red"), false);
  assert.equal(clean.includes("12 Jan 2027"), true);
  assert.equal(clean.includes("₹45,500"), true);
});

test("conflict detector flags deadline and amount mismatches without overwriting document", () => {
  const findings: WebContextFinding[] = [
    {
      id: "f1",
      title: "Updated Fee Notice",
      summary: "The last date for B.Tech CSE Sem 6 fee payment is extended to 12 Jan 2027. Payable ₹46,000.",
      url: "https://svit.ac.in/notice",
      domain: "svit.ac.in",
      source_type: "Official college domain",
      tier: "official_edu",
      rank_score: 98,
      query: "fee circular",
      fetched_at_iso: new Date().toISOString(),
      fetched_at_ist: "26 Dec 2026, 09:40 am IST",
      page_read: true,
    },
  ];
  const conflicts = detectWebConflicts(
    { deadline_date: "2027-01-10", amount_inr: 45500 },
    findings
  );
  assert.equal(conflicts.length, 2);
  assert.equal(conflicts[0].field, "deadline");
  assert.match(conflicts[0].message, /10 Jan 2027/);
  assert.match(conflicts[0].message, /12 Jan 2027/);
  assert.equal(conflicts[1].field, "amount");
});

test("source labelling classifies document, official website, both, conflict, and unavailable", () => {
  assert.equal(
    classifyAnswerSources("From your document: The deadline is 10 Jan 2027.").source_kind,
    "document"
  );
  assert.equal(
    classifyAnswerSources("From the official website: Check [svit.ac.in](https://svit.ac.in).").source_kind,
    "official_web"
  );
  assert.equal(
    classifyAnswerSources("From your document and the official website: Both list ₹45,500.").source_kind,
    "both"
  );
  assert.equal(
    classifyAnswerSources("There is a conflict: document says 10 Jan, official website says 12 Jan.").conflict_detected,
    true
  );
  assert.equal(
    classifyAnswerSources("I could not find this in your document or verified web context.").unavailable,
    true
  );
});

test("missing SARVAM_API_KEY throws honest SarvamConfigError (no mock fallback)", () => {
  const prev = process.env.SARVAM_API_KEY;
  delete process.env.SARVAM_API_KEY;
  assert.throws(() => getSarvamApiKey(), SarvamConfigError);
  if (prev !== undefined) process.env.SARVAM_API_KEY = prev;
});
