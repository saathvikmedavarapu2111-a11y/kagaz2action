import assert from "node:assert/strict";
import test from "node:test";
import { analyzeExtractedDocument } from "../src/lib/rules/analyze";

test("college fee circular flags blank signature and extracts deadline/amount", () => {
  const analysis = analyzeExtractedDocument(
    "college-fee-circular",
    {
      institution_name: "SVIT",
      circular_title: "Fee Circular",
      deadline_date: "2027-01-10",
      total_amount_inr: 45500,
      signature_present: false,
      required_documents: ["Marks memo", "Income certificate"],
    },
    { total_amount_inr: { confidence: 0.95, sources: [] } },
    new Date("2026-12-27T10:00:00+05:30")
  );
  assert.equal(analysis.deadline_status, "extracted");
  assert.equal(analysis.amount_inr, 45500);
  assert.equal(
    analysis.anomalies.some((a) => a.code === "blank_signature"),
    true
  );
  assert.equal(analysis.low_confidence_fields.length, 0);
});

test("utility bill catches ₹250 line-item sum mismatch and 72h urgent deadline", () => {
  const analysis = analyzeExtractedDocument(
    "utility-bill",
    {
      provider_name: "City Power",
      due_date: "2026-12-28",
      total_amount_inr: 2650,
      line_items: [
        { label: "Energy", amount_inr: 1840 },
        { label: "Fixed", amount_inr: 320 },
        { label: "Duty", amount_inr: 150 },
        { label: "Meter", amount_inr: 90 },
      ],
    },
    {},
    new Date("2026-12-27T10:00:00+05:30")
  );
  assert.equal(
    analysis.anomalies.some((a) => a.code === "sum_mismatch"),
    true
  );
  assert.equal(
    analysis.anomalies.some((a) => a.code === "deadline_within_72h"),
    true
  );
});

test("missing deadline sets deadline_status=unknown and never guesses", () => {
  const analysis = analyzeExtractedDocument(
    "college-fee-circular",
    {
      institution_name: "Demo College",
      deadline_date: null,
      total_amount_inr: 10000,
      signature_present: true,
    },
    { total_amount_inr: { confidence: 0.52, sources: [] } }
  );
  assert.equal(analysis.deadline_status, "unknown");
  assert.match(analysis.deadline_label, /unknown/i);
  assert.equal(
    analysis.anomalies.some((a) => a.code === "missing_deadline"),
    true
  );
  assert.equal(analysis.low_confidence_fields.length, 1);
});

test("insurance renewal catches premium jump >= 10%", () => {
  const analysis = analyzeExtractedDocument(
    "insurance-renewal",
    {
      insurer_name: "Suraksha Health",
      renewal_due_date: "2027-01-02",
      premium_amount_inr: 18450,
      previous_premium_inr: 14200,
    },
    {},
    new Date("2026-12-27T10:00:00+05:30")
  );
  assert.equal(
    analysis.anomalies.some((a) => a.code === "premium_jump"),
    true
  );
  assert.match(analysis.anomaly_sentence, /30%/);
});
