export function sanitizeHtmlToText(html: string, maxChars = 2400): string {
  const stripped = html
    // Remove script, style, noscript, svg, nav, footer, header blocks
    .replace(/<(script|style|noscript|svg|nav|footer|iframe)[\s\S]*?<\/\1>/gi, " ")
    // Remove HTML comments
    .replace(/<!--[\s\S]*?-->/g, " ")
    // Replace block tags with newlines/spaces
    .replace(/<\/?(p|div|li|br|h[1-6]|tr|td|th|section|article)[^>]*>/gi, "\n")
    // Strip remaining HTML tags
    .replace(/<[^>]+>/g, " ")
    // Decode common HTML entities
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#8377;/gi, "₹")
    // Remove non-printable control characters
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    // Collapse whitespace
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();

  if (stripped.length <= maxChars) return stripped;
  return `${stripped.slice(0, maxChars).trim()}…`;
}

export function formatIstTimestamp(date: Date = new Date()): string {
  const formatted = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
  return `${formatted} IST`;
}

export function classifyAnswerSources(
  reply: string
): {
  source_kind: "document" | "official_web" | "both" | "unavailable" | "conflict";
  unavailable: boolean;
  conflict_detected: boolean;
} {
  const lower = reply.toLowerCase();

  const unavailable =
    lower.includes("could not find this in your document or verified web context") ||
    lower.includes("not found in your document or verified web context") ||
    lower.includes("don't have that information in your document");

  if (unavailable) {
    return { source_kind: "unavailable", unavailable: true, conflict_detected: false };
  }

  const conflict_detected =
    lower.includes("conflict") ||
    (lower.includes("document says") && lower.includes("official website"));

  if (conflict_detected) {
    return { source_kind: "conflict", unavailable: false, conflict_detected: true };
  }

  const hasBoth = lower.includes("from your document and the official website");
  const hasDoc = lower.includes("from your document");
  const hasWeb = lower.includes("from the official website");

  if (hasBoth || (hasDoc && hasWeb)) {
    return { source_kind: "both", unavailable: false, conflict_detected: false };
  }
  if (hasWeb) {
    return { source_kind: "official_web", unavailable: false, conflict_detected: false };
  }
  return { source_kind: "document", unavailable: false, conflict_detected: false };
}
