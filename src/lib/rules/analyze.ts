import type {
  DeadlineStatus,
  DocTypeId,
  FieldAnnotation,
  LineItem,
} from "@/lib/sarvam/types";

export interface AnomalyFlag {
  code:
    | "blank_signature"
    | "sum_mismatch"
    | "missing_deadline"
    | "deadline_passed"
    | "deadline_within_72h"
    | "premium_jump";
  severity: "high" | "medium";
  message: string;
}

export interface DocumentAnalysis {
  doc_type: DocTypeId;
  organisation: string | null;
  title: string;
  deadline_iso: string | null;
  deadline_label: string;
  deadline_status: DeadlineStatus;
  amount_inr: number | null;
  amount_label: string;
  anomalies: AnomalyFlag[];
  anomaly_sentence: string;
  next_action: string;
  low_confidence_fields: Array<{ field: string; confidence: number }>;
}

function formatInr(amount: number | null): string {
  if (amount === null || !Number.isFinite(amount)) return "Amount not found";
  return `₹${amount.toLocaleString("en-IN")}`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "Deadline unknown — not guessed";
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function toNumber(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function toStringOrNull(v: unknown): string | null {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
}

export function analyzeExtractedDocument(
  docType: DocTypeId,
  result: Record<string, unknown>,
  annotations: Record<string, FieldAnnotation | unknown> = {},
  now: Date = new Date()
): DocumentAnalysis {
  const anomalies: AnomalyFlag[] = [];

  const organisation =
    toStringOrNull(result.institution_name) ??
    toStringOrNull(result.provider_name) ??
    toStringOrNull(result.insurer_name);

  const title =
    toStringOrNull(result.circular_title) ??
    (docType === "college-fee-circular"
      ? "College Fee / Scholarship Circular"
      : docType === "utility-bill"
        ? "Electricity Utility Bill"
        : "Health Insurance Renewal Notice");

  const deadlineIso =
    toStringOrNull(result.deadline_date) ??
    toStringOrNull(result.due_date) ??
    toStringOrNull(result.renewal_due_date);

  const deadlineStatus: DeadlineStatus = deadlineIso ? "extracted" : "unknown";

  if (!deadlineIso) {
    anomalies.push({
      code: "missing_deadline",
      severity: "high",
      message:
        "No official deadline was found in this document. Confirm the last date with the issuing office before acting.",
    });
  } else {
    const dueMs = new Date(`${deadlineIso}T23:59:59+05:30`).getTime();
    if (!Number.isNaN(dueMs)) {
      const diffHours = (dueMs - now.getTime()) / (1000 * 60 * 60);
      if (diffHours < 0) {
        anomalies.push({
          code: "deadline_passed",
          severity: "high",
          message: `The printed deadline (${formatDate(deadlineIso)}) has already passed.`,
        });
      } else if (diffHours <= 72) {
        anomalies.push({
          code: "deadline_within_72h",
          severity: "high",
          message: `The printed deadline (${formatDate(deadlineIso)}) is within 72 hours.`,
        });
      }
    }
  }

  const amountInr =
    toNumber(result.total_amount_inr) ?? toNumber(result.premium_amount_inr);

  // Rule: blank signature on college fee circular
  if (docType === "college-fee-circular" && result.signature_present === false) {
    anomalies.push({
      code: "blank_signature",
      severity: "high",
      message:
        "The authorized signature block is blank — verify with the Accounts Office before submitting.",
    });
  }

  // Rule: line items sum vs printed total
  const items = Array.isArray(result.line_items)
    ? (result.line_items as LineItem[])
    : [];
  if (items.length > 0 && amountInr !== null) {
    const sum = items.reduce((acc, it) => acc + (toNumber(it.amount_inr) ?? 0), 0);
    if (sum > 0 && sum !== amountInr) {
      anomalies.push({
        code: "sum_mismatch",
        severity: "high",
        message: `Charges add up to ${formatInr(sum)}, but the printed total is ${formatInr(amountInr)} — a ${formatInr(Math.abs(amountInr - sum))} mismatch.`,
      });
    }
  }

  // Rule: insurance premium jump vs previous year
  if (docType === "insurance-renewal") {
    const prev = toNumber(result.previous_premium_inr);
    if (prev !== null && prev > 0 && amountInr !== null && amountInr > prev) {
      const pct = Math.round(((amountInr - prev) / prev) * 100);
      if (pct >= 10) {
        anomalies.push({
          code: "premium_jump",
          severity: pct >= 20 ? "high" : "medium",
          message: `Renewal premium rose ${pct}% compared to last year (from ${formatInr(prev)} to ${formatInr(amountInr)}).`,
        });
      }
    }
  }

  // Check confidence < 0.7 on deadline/amount fields
  const lowConfidenceFields: Array<{ field: string; confidence: number }> = [];
  for (const field of [
    "deadline_date",
    "due_date",
    "renewal_due_date",
    "total_amount_inr",
    "premium_amount_inr",
  ]) {
    if (!(field in result) || result[field] === null || result[field] === undefined) {
      continue;
    }
    const ann = annotations[field] as Partial<FieldAnnotation> | undefined;
    if (ann && typeof ann.confidence === "number" && ann.confidence < 0.7) {
      lowConfidenceFields.push({ field, confidence: ann.confidence });
    }
  }

  const anomalySentence =
    anomalies[0]?.message ??
    "No provable anomaly was triggered from the extracted fields — still double-check before acting.";

  const nextAction = buildNextAction(docType, result, deadlineIso, amountInr, anomalies);

  return {
    doc_type: docType,
    organisation,
    title,
    deadline_iso: deadlineIso,
    deadline_label: formatDate(deadlineIso),
    deadline_status: deadlineStatus,
    amount_inr: amountInr,
    amount_label: formatInr(amountInr),
    anomalies,
    anomaly_sentence: anomalySentence,
    next_action: nextAction,
    low_confidence_fields: lowConfidenceFields,
  };
}

function buildNextAction(
  docType: DocTypeId,
  result: Record<string, unknown>,
  deadlineIso: string | null,
  amountInr: number | null,
  anomalies: AnomalyFlag[]
): string {
  const dueText = deadlineIso ? `before ${formatDate(deadlineIso)}` : "once the official deadline is confirmed";
  if (docType === "college-fee-circular") {
    const reqs = Array.isArray(result.required_documents)
      ? (result.required_documents as string[]).filter(Boolean)
      : [];
    const reqText = reqs.length > 0 ? `Collect ${reqs.join(" and ")}, ` : "";
    const sigText = anomalies.some((a) => a.code === "blank_signature")
      ? "confirm the signed copy with the office, "
      : "";
    return `${reqText}${sigText}and complete payment (${formatInr(amountInr)}) ${dueText}.`;
  }
  if (docType === "utility-bill") {
    if (anomalies.some((a) => a.code === "sum_mismatch")) {
      return `Review the itemized charges and ask the provider to verify the mismatch before paying ${formatInr(amountInr)} ${dueText}.`;
    }
    return `Verify the meter units and pay ${formatInr(amountInr)} ${dueText}.`;
  }
  return `Review the coverage and renewal terms (${formatInr(amountInr)}) and confirm any required KYC updates ${dueText}.`;
}
