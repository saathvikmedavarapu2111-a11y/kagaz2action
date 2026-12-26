import type { SourceTier } from "./types";

const LOW_TRUST_DOMAINS = [
  "quora.com",
  "reddit.com",
  "medium.com",
  "blogspot.com",
  "wordpress.com",
  "facebook.com",
  "instagram.com",
  "youtube.com",
  "x.com",
  "twitter.com",
  "pinterest.com",
  "linkedin.com",
  "shiksha.com",
  "collegedunia.com",
  "jagranjosh.com",
  "ndtv.com",
  "indiatoday.in",
  "timesofindia.indiatimes.com",
  "hindustantimes.com",
];

const STOP_WORDS = new Set([
  "of",
  "the",
  "and",
  "for",
  "india",
  "indian",
  "institute",
  "college",
  "university",
  "limited",
  "ltd",
  "pvt",
  "power",
  "health",
  "insurance",
  "distribution",
  "company",
  "services",
]);

export function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

export function orgTokens(organisation: string | null): string[] {
  if (!organisation) return [];
  return organisation
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

export function classifyDomain(
  url: string,
  organisation: string | null
): { tier: SourceTier; score: number; source_type: string; domain: string } {
  const domain = getDomain(url);
  if (!domain) {
    return { tier: "low_trust", score: 0, source_type: "Unverified link", domain: "" };
  }

  // Government official domains (highest priority)
  if (domain.endsWith(".gov.in") || domain.endsWith(".nic.in") || domain.endsWith(".gov")) {
    return {
      tier: "official_gov",
      score: 100,
      source_type: "Government portal",
      domain,
    };
  }

  // Official academic domains
  if (domain.endsWith(".ac.in") || domain.endsWith(".edu.in") || domain.endsWith(".edu")) {
    const tokens = orgTokens(organisation);
    const matchesOrg = tokens.some((t) => domain.includes(t));
    return {
      tier: "official_edu",
      score: matchesOrg ? 98 : 88,
      source_type: matchesOrg ? "Official college domain" : "Academic portal",
      domain,
    };
  }

  // Demote blogs, forums, social media, news aggregators
  if (
    LOW_TRUST_DOMAINS.some(
      (bad) => domain === bad || domain.endsWith(`.${bad}`)
    )
  ) {
    return {
      tier: "low_trust",
      score: 15,
      source_type: "News / forum / third-party",
      domain,
    };
  }

  // Organisation's own domain match
  const tokens = orgTokens(organisation);
  const matched = tokens.filter((t) => domain.includes(t));
  if (matched.length > 0) {
    return {
      tier: "official_org",
      score: 90 + Math.min(matched.length * 3, 6),
      source_type: "Official organisation domain",
      domain,
    };
  }

  // Recognised Indian regulatory / insurance / utility authority domains
  if (
    domain.endsWith("irdai.gov.in") ||
    domain.endsWith("rbi.org.in") ||
    domain.endsWith("ugc.ac.in") ||
    domain.endsWith("aicte-india.org") ||
    domain.endsWith("scholarships.gov.in") ||
    domain.endsWith("consumerhelpline.gov.in") ||
    domain.endsWith("pgportal.gov.in")
  ) {
    return {
      tier: "official_gov",
      score: 99,
      source_type: "Official regulator / portal",
      domain,
    };
  }

  return {
    tier: "general",
    score: 40,
    source_type: "Web source",
    domain,
  };
}

export function rankSearchResults<T extends { url: string; title?: string }>(
  items: T[],
  organisation: string | null,
  includeLowTrust = false
): Array<T & { tier: SourceTier; score: number; source_type: string; domain: string }> {
  const seenUrls = new Set<string>();
  const ranked: Array<T & { tier: SourceTier; score: number; source_type: string; domain: string }> = [];

  for (const item of items) {
    if (!item.url || seenUrls.has(item.url)) continue;
    seenUrls.add(item.url);

    const meta = classifyDomain(item.url, organisation);
    if (!includeLowTrust && meta.tier === "low_trust") continue;
    ranked.push({ ...item, ...meta });
  }

  ranked.sort((a, b) => b.score - a.score);
  return ranked;
}
