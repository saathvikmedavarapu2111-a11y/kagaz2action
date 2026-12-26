import type { DocTypeId } from "@/lib/sarvam/types";

export interface SafeSearchFields {
  doc_type: DocTypeId;
  organisation: string | null;
  title_or_context: string | null;
  course_or_policy_type: string | null;
  period_or_year: string | null;
}

export interface PrivacyFilterResult {
  valid: boolean;
  query: string;
  reasons: string[];
}

const PRIVATE_FIELD_KEYS = [
  "student_name",
  "consumer_name",
  "policy_holder_name",
  "account_number",
  "policy_number",
  "contact",
  "address",
  "email",
  "phone",
] as const;

export function extractSafeSearchFields(
  docType: DocTypeId,
  raw: Record<string, unknown>
): SafeSearchFields {
  const str = (key: string): string | null => {
    const v = raw[key];
    return typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
  };

  if (docType === "college-fee-circular") {
    return {
      doc_type: docType,
      organisation: str("institution_name"),
      title_or_context: str("circular_title"),
      course_or_policy_type: str("course_or_semester"),
      period_or_year: extractYear(str("deadline_date")),
    };
  }
  if (docType === "utility-bill") {
    return {
      doc_type: docType,
      organisation: str("provider_name"),
      title_or_context: "electricity bill dispute grievance portal",
      course_or_policy_type: null,
      period_or_year: str("bill_period") ?? extractYear(str("due_date")),
    };
  }
  return {
    doc_type: docType,
    organisation: str("insurer_name"),
    title_or_context: "health insurance renewal process terms",
    course_or_policy_type: str("policy_type"),
    period_or_year: extractYear(str("renewal_due_date")),
  };
}

function extractYear(dateStr: string | null): string | null {
  if (!dateStr) return null;
  const m = dateStr.match(/\b(20\d{2})\b/);
  return m ? m[1] : null;
}

export function collectPrivateValues(raw: Record<string, unknown>): string[] {
  const values: string[] = [];

  for (const key of PRIVATE_FIELD_KEYS) {
    const v = raw[key];
    if (typeof v !== "string") continue;
    const trimmed = v.trim();
    if (!trimmed) continue;

    // Split composite contacts like "email | phone"
    for (const part of trimmed.split(/[|·,;]+/)) {
      const token = part.trim();
      if (token.length >= 3) values.push(token);
      // Also capture email / phone sub-tokens
      for (const email of token.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? []) {
        values.push(email);
      }
      for (const digits of token.match(/\+?\d[\d\s-]{6,}\d/g) ?? []) {
        values.push(digits.trim());
      }
    }
  }

  // Exact personal amounts (never send exact fee/bill/premium values in web queries)
  for (const amtKey of [
    "total_amount_inr",
    "premium_amount_inr",
    "previous_premium_inr",
    "late_fee_inr",
    "coverage_amount_inr",
  ]) {
    const n = raw[amtKey];
    if (typeof n === "number" && Number.isFinite(n) && n > 0) {
      values.push(String(n));
      values.push(n.toLocaleString("en-IN"));
    }
  }

  return Array.from(new Set(values));
}

export function validateSearchQuery(
  rawQuery: string,
  extractedFields: Record<string, unknown>
): PrivacyFilterResult {
  const reasons: string[] = [];
  let query = rawQuery.replace(/\s+/g, " ").replace(/["<>]/g, "").trim();

  if (!query || query.length < 4) {
    return { valid: false, query: "", reasons: ["Query too short"] };
  }

  // Hard limit on length
  if (query.length > 140) {
    query = query.slice(0, 140).trim();
  }

  // Block email addresses
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(query)) {
    reasons.push("Contains email address");
  }

  // Block phone numbers or long numeric IDs (6+ consecutive digits)
  if (/\b\d{6,}\b/.test(query.replace(/[-\s]/g, ""))) {
    reasons.push("Contains phone number or account/policy ID");
  }

  // Block currency amounts (₹ / Rs / INR followed by number)
  if (/(?:₹|rs\.?|inr)\s*\d[\d,]*/i.test(query)) {
    reasons.push("Contains currency amount");
  }

  const lower = query.toLowerCase();
  const privateVals = collectPrivateValues(extractedFields);
  for (const pv of privateVals) {
    const pvLower = pv.toLowerCase();
    // Skip very generic 1-2 char fragments
    if (pvLower.length < 3) continue;
    if (/^\d+$/.test(pvLower)) {
      // Exact numeric match boundary for numbers
      const re = new RegExp(`(?<!\\d)${escapeRegExp(pvLower)}(?!\\d)`);
      if (re.test(lower)) {
        reasons.push(`Contains private numeric value (${pv})`);
      }
    } else if (lower.includes(pvLower)) {
      reasons.push(`Contains private field value (${pv})`);
    }
  }

  return {
    valid: reasons.length === 0,
    query,
    reasons,
  };
}

export function sanitizeQueries(
  candidates: string[],
  extractedFields: Record<string, unknown>
): { accepted: string[]; rejected: Array<{ query: string; reasons: string[] }> } {
  const seen = new Set<string>();
  const accepted: string[] = [];
  const rejected: Array<{ query: string; reasons: string[] }> = [];

  for (const c of candidates) {
    const check = validateSearchQuery(c, extractedFields);
    if (!check.valid) {
      rejected.push({ query: c, reasons: check.reasons });
      continue;
    }
    const key = check.query.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      accepted.push(check.query);
    }
  }

  return { accepted: accepted.slice(0, 4), rejected };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
