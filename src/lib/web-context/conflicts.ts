import type { WebConflict, WebContextFinding } from "./types";

const ISO_DATE_RE = /\b(20\d{2}-\d{2}-\d{2})\b/g;
const D_M_Y_RE =
  /\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+(20\d{2}))?\b/gi;

const MONTHS: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function extractIsoDatesFromText(text: string, fallbackYear: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(ISO_DATE_RE)) {
    out.add(m[1]);
  }
  for (const m of text.matchAll(D_M_Y_RE)) {
    const day = m[1].padStart(2, "0");
    const monKey = m[2].slice(0, 3).toLowerCase();
    const mon = MONTHS[monKey];
    const year = m[3] ?? fallbackYear;
    if (mon) out.add(`${year}-${mon}-${day}`);
  }
  return Array.from(out);
}

/**
 * Deterministically flags conflicts between the uploaded document's deadline/amount
 * and dates/amounts explicitly quoted in verified official web findings.
 * Never overwrites document values.
 */
export function detectWebConflicts(
  docFacts: { deadline_date?: string | null; amount_inr?: number | null },
  findings: WebContextFinding[]
): WebConflict[] {
  const conflicts: WebConflict[] = [];
  const docDeadline = docFacts.deadline_date ?? null;
  const fallbackYear = docDeadline?.slice(0, 4) ?? "2027";

  for (const f of findings) {
    if (f.tier === "low_trust") continue;
    const text = `${f.title} ${f.summary}`;

    if (docDeadline) {
      const mentionsDeadlineWord = /last date|deadline|due date|extended|renew by|closing date/i.test(
        text
      );
      if (mentionsDeadlineWord) {
        const webDates = extractIsoDatesFromText(text, fallbackYear);
        const differentDate = webDates.find((d) => d !== docDeadline);
        if (differentDate) {
          conflicts.push({
            field: "deadline",
            document_value: shortDate(docDeadline),
            web_value: shortDate(differentDate),
            source_url: f.url,
            source_domain: f.domain,
            message: `Document says ${shortDate(docDeadline)}. Official website (${f.domain}) currently shows ${shortDate(differentDate)}. Please confirm before acting.`,
          });
        }
      }
    }

    if (typeof docFacts.amount_inr === "number" && docFacts.amount_inr > 0) {
      const amountMatches = text.matchAll(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/gi);
      for (const m of amountMatches) {
        const parsed = Number(m[1].replace(/,/g, ""));
        if (Number.isFinite(parsed) && parsed > 0 && parsed !== docFacts.amount_inr) {
          // Flag only close comparable totals (within 50% difference) to avoid unrelated fees
          const ratio = parsed / docFacts.amount_inr;
          if (ratio >= 0.5 && ratio <= 1.6) {
            conflicts.push({
              field: "amount",
              document_value: `₹${docFacts.amount_inr.toLocaleString("en-IN")}`,
              web_value: `₹${parsed.toLocaleString("en-IN")}`,
              source_url: f.url,
              source_domain: f.domain,
              message: `Document says ₹${docFacts.amount_inr.toLocaleString("en-IN")}. Official website (${f.domain}) mentions ₹${parsed.toLocaleString("en-IN")}. Please confirm before acting.`,
            });
            break;
          }
        }
      }
    }
  }

  return conflicts;
}
