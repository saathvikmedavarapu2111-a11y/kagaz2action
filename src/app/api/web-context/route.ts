import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/store";
import {
  callSarvamChat,
  SarvamApiError,
  SarvamConfigError,
} from "@/lib/sarvam/chat";
import {
  runWebSearchTurn,
  SarvamManagedAgentError,
} from "@/lib/sarvam/managed-agents";
import type { DocTypeId, SarvamExtractResultEnvelope } from "@/lib/sarvam/types";
import { canAccessUploadedDoc, getUploadedDoc } from "@/lib/uploads/store";
import { getCachedWebContext, setCachedWebContext } from "@/lib/web-context/cache";
import { detectWebConflicts } from "@/lib/web-context/conflicts";
import {
  extractSafeSearchFields,
  sanitizeQueries,
} from "@/lib/web-context/privacy";
import { rankSearchResults } from "@/lib/web-context/ranking";
import { formatIstTimestamp } from "@/lib/web-context/sanitize";
import {
  detectSearchProvider,
  executeWebSearch,
  fetchOfficialPageExcerpt,
  type RawSearchHit,
} from "@/lib/web-context/search";
import type { WebContextFinding, WebContextResult } from "@/lib/web-context/types";

const ALLOWED_DOCS = new Set<DocTypeId>([
  "college-fee-circular",
  "utility-bill",
  "insurance-renewal",
]);

function loadExtractedEnvelope(docType: DocTypeId): SarvamExtractResultEnvelope | null {
  const filePath = path.join(process.cwd(), "demo-docs", "results", `${docType}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as SarvamExtractResultEnvelope;
  } catch {
    return null;
  }
}

function parseQueryLines(raw: string): string[] {
  // Accept JSON array or newline/numbered list from Sarvam 105B
  const trimmed = raw.trim();
  const jsonMatch = trimmed.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    try {
      const arr = JSON.parse(jsonMatch[0]) as unknown;
      if (Array.isArray(arr)) {
        return arr.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
      }
    } catch {
      // fall through to line parser
    }
  }
  return trimmed
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim())
    .filter((line) => line.length >= 4 && line.length <= 140);
}

export async function GET(req: NextRequest) {
  const uploadedDocId = req.nextUrl.searchParams.get("uploadedDocId")?.trim();
  if (uploadedDocId) {
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    const userId = verifySessionToken(token)?.id ?? null;
    const rec = getUploadedDoc(uploadedDocId);
    if (!rec) {
      return NextResponse.json({ cached: null }, { status: 200 });
    }
    if (!canAccessUploadedDoc(rec, userId)) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }
    const cached = getCachedWebContext(`up:${rec.id}`);
    return NextResponse.json(cached ?? { cached: null }, { status: 200 });
  }

  const docParam = req.nextUrl.searchParams.get("doc") as DocTypeId | null;
  if (!docParam || !ALLOWED_DOCS.has(docParam)) {
    return NextResponse.json({ error: "Invalid document type." }, { status: 400 });
  }
  const cached = getCachedWebContext(`doc:${docParam}`);
  if (!cached) {
    return NextResponse.json({ cached: null }, { status: 200 });
  }
  return NextResponse.json(cached, { status: 200 });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    doc?: string;
    uploadedDocId?: string;
    refresh?: boolean;
  };

  let docType: DocTypeId;
  let cacheKey: string;
  let envelope: { result: Record<string, unknown> } | null = null;

  if (typeof body.uploadedDocId === "string" && body.uploadedDocId.trim()) {
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    const userId = verifySessionToken(token)?.id ?? null;
    const rec = getUploadedDoc(body.uploadedDocId.trim());
    if (!rec) {
      return NextResponse.json(
        { error: "Uploaded document not found." },
        { status: 404 }
      );
    }
    if (!canAccessUploadedDoc(rec, userId)) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }
    docType = rec.doc_type;
    cacheKey = `up:${rec.id}`;
    envelope = { result: rec.result };
  } else {
    const dt = body.doc as DocTypeId | undefined;
    if (!dt || !ALLOWED_DOCS.has(dt)) {
      return NextResponse.json({ error: "Invalid document type." }, { status: 400 });
    }
    docType = dt;
    cacheKey = `doc:${docType}`;
    envelope = loadExtractedEnvelope(docType);
  }

  if (!envelope) {
    const res: WebContextResult = {
      status: "error",
      doc_type: docType,
      organisation: null,
      provider: null,
      queries: [],
      findings: [],
      conflicts: [],
      cached: false,
      fetched_at_ist: null,
      message: "No extracted document data found for this document yet.",
    };
    return NextResponse.json(res, { status: 404 });
  }

  if (!body.refresh) {
    const cached = getCachedWebContext(cacheKey);
    if (cached) return NextResponse.json(cached, { status: 200 });
  }

  const safeFields = extractSafeSearchFields(docType, envelope.result);

  // Step 1: Real Sarvam 105B generates privacy-safe web search queries from safe fields only
  let acceptedQueries: string[] = [];
  try {
    const queryGen = await callSarvamChat({
      temperature: 0.1,
      maxTokens: 2048,
      messages: [
        {
          role: "system",
          content:
            "You generate focused web search queries to find official portals, notices, payment pages, or dispute/renewal procedures in India. Rules: 1) Return ONLY a JSON array of 2 to 3 short search query strings. 2) Use ONLY the non-private fields provided. 3) NEVER include any person name, account number, policy number, phone number, email, address, or currency amount. 4) Prefer queries that find official .gov.in, .nic.in, .ac.in, or the organisation's own website.",
        },
        {
          role: "user",
          content: JSON.stringify(safeFields),
        },
      ],
    });
    const rawCandidates = parseQueryLines(queryGen.content);
    const filtered = sanitizeQueries(rawCandidates, envelope.result);
    acceptedQueries = filtered.accepted;
  } catch (err) {
    if (err instanceof SarvamConfigError) {
      const res: WebContextResult = {
        status: "setup_required",
        doc_type: docType,
        organisation: safeFields.organisation,
        provider: null,
        queries: [],
        findings: [],
        conflicts: [],
        cached: false,
        fetched_at_ist: null,
        message: err.message,
        missing_env: err.missingEnv,
      };
      return NextResponse.json(res, { status: 200 });
    }
    const status = err instanceof SarvamApiError ? err.status : 502;
    const message =
      err instanceof Error ? err.message : "Failed to generate search queries with Sarvam 105B.";
    const res: WebContextResult = {
      status: "error",
      doc_type: docType,
      organisation: safeFields.organisation,
      provider: null,
      queries: [],
      findings: [],
      conflicts: [],
      cached: false,
      fetched_at_ist: null,
      message,
    };
    return NextResponse.json(res, { status });
  }

  if (acceptedQueries.length === 0) {
    const res: WebContextResult = {
      status: "empty",
      doc_type: docType,
      organisation: safeFields.organisation,
      provider: null,
      queries: [],
      findings: [],
      conflicts: [],
      cached: false,
      fetched_at_ist: formatIstTimestamp(),
      message: "Could not produce a privacy-safe search query from this document.",
    };
    return NextResponse.json(res, { status: 200 });
  }

  // Step 2: Prefer Sarvam Managed Agents built-in web_search (uses SARVAM_API_KEY only)
  const searchCfg = detectSearchProvider();
  if (!searchCfg.provider || !searchCfg.key) {
    try {
      const prompt = [
        "Use your built-in web_search tool to run these privacy-safe queries and find official Indian portals, notices, payment pages, or dispute/renewal procedures:",
        ...acceptedQueries.map((q, i) => `${i + 1}. ${q}`),
        "",
        "Return ONLY a JSON array of up to 4 verified official findings (prioritize .gov.in, .nic.in, .ac.in, .edu.in, or the organisation's own domain; avoid blogs/forums/news). Each object must have:",
        '{"title": "...", "url": "https://...", "summary": "1-2 short factual sentences strictly from the found page", "query": "which query found it"}',
        "If no trustworthy official result exists, return []. Never invent URLs, dates, amounts, or contact details.",
      ].join("\n");

      const turn = await runWebSearchTurn(prompt);
      const unfenced = turn.text
        .replace(/```(?:json)?/gi, "")
        .replace(/\[cite:[^\]]+\]/g, "")
        .trim();

      let parsedFindings: Array<{
        title?: string;
        url?: string;
        summary?: string;
        query?: string;
      }> = [];

      const rawJsonMatch = unfenced.match(/\[[\s\S]*\]/);
      if (rawJsonMatch) {
        try {
          const arr = JSON.parse(rawJsonMatch[0]) as unknown;
          if (Array.isArray(arr)) {
            parsedFindings = arr.filter(
              (item): item is { title?: string; url?: string; summary?: string; query?: string } =>
                Boolean(item && typeof item === "object")
            );
          }
        } catch {
          // Fall back to parsing individual complete JSON objects
        }
      }

      if (parsedFindings.length === 0) {
        for (const m of unfenced.matchAll(/\{[^{}]*"url"\s*:\s*"https?:\/\/[^"]+"[^{}]*\}/g)) {
          try {
            parsedFindings.push(JSON.parse(m[0]) as {
              title?: string;
              url?: string;
              summary?: string;
              query?: string;
            });
          } catch {
            // skip incomplete object
          }
        }
      }

      const rawHits =
        parsedFindings.length > 0
          ? parsedFindings
              .filter((f) => typeof f.url === "string" && /^https?:\/\//i.test(f.url))
              .map((f) => ({
                title: (f.title ?? f.url ?? "").trim(),
                url: f.url!.trim(),
                summary: (f.summary ?? "").replace(/\[cite:[^\]]+\]/g, "").trim(),
                query: (f.query ?? acceptedQueries[0]).trim(),
              }))
          : turn.citations.map((c) => ({
              title: c.title,
              url: c.url,
              summary: "Verified official source found via Sarvam Managed Agents.",
              query: acceptedQueries[0],
            }));

      const rankedManaged = rankSearchResults(rawHits, safeFields.organisation, false).slice(
        0,
        4
      );
      const now = new Date();
      const ist = formatIstTimestamp(now);

      if (rankedManaged.length === 0) {
        const emptyRes: WebContextResult = {
          status: "empty",
          doc_type: docType,
          organisation: safeFields.organisation,
          provider: "sarvam-managed-agents",
          queries: acceptedQueries,
          findings: [],
          conflicts: [],
          cached: false,
          fetched_at_ist: ist,
          message: "No verified official web context found yet.",
        };
        setCachedWebContext(cacheKey, emptyRes);
        return NextResponse.json(emptyRes, { status: 200 });
      }

      const findings: WebContextFinding[] = rankedManaged.map((hit, i) => ({
        id: `${docType}-ma-${i + 1}`,
        title: hit.title,
        summary:
          hit.summary || "Official page found; open the link to verify details.",
        url: hit.url,
        domain: hit.domain,
        source_type: hit.source_type,
        tier: hit.tier,
        rank_score: hit.score,
        query: hit.query,
        fetched_at_iso: now.toISOString(),
        fetched_at_ist: ist,
        page_read: true,
      }));

      const docDeadline =
        (envelope.result.deadline_date as string | null | undefined) ??
        (envelope.result.due_date as string | null | undefined) ??
        (envelope.result.renewal_due_date as string | null | undefined) ??
        null;
      const docAmount =
        (envelope.result.total_amount_inr as number | null | undefined) ??
        (envelope.result.premium_amount_inr as number | null | undefined) ??
        null;

      const conflicts = detectWebConflicts(
        { deadline_date: docDeadline, amount_inr: docAmount },
        findings
      );

      const managedResult: WebContextResult = {
        status: "ok",
        doc_type: docType,
        organisation: safeFields.organisation,
        provider: "sarvam-managed-agents",
        queries: acceptedQueries,
        findings,
        conflicts,
        cached: false,
        fetched_at_ist: ist,
        message:
          conflicts.length > 0
            ? "Official sources found with details that differ from your document. Review before acting."
            : `Found ${findings.length} web source${findings.length === 1 ? "" : "s"} via Sarvam Managed Agents.`,
      };
      setCachedWebContext(cacheKey, managedResult);
      return NextResponse.json(managedResult, { status: 200 });
    } catch (err) {
      if (err instanceof SarvamConfigError) {
        return NextResponse.json(
          {
            status: "setup_required",
            doc_type: docType,
            organisation: safeFields.organisation,
            provider: null,
            queries: acceptedQueries,
            findings: [],
            conflicts: [],
            cached: false,
            fetched_at_ist: null,
            message: err.message,
            missing_env: err.missingEnv,
          } satisfies WebContextResult,
          { status: 200 }
        );
      }
      const status =
        err instanceof SarvamManagedAgentError || err instanceof SarvamApiError
          ? err.status
          : 502;
      return NextResponse.json(
        {
          status: "error",
          doc_type: docType,
          organisation: safeFields.organisation,
          provider: "sarvam-managed-agents",
          queries: acceptedQueries,
          findings: [],
          conflicts: [],
          cached: false,
          fetched_at_ist: null,
          message:
            err instanceof Error
              ? err.message
              : "Sarvam Managed Agents web search failed.",
        } satisfies WebContextResult,
        { status }
      );
    }
  }

  // Step 3: Run live web search across validated queries
  const allHits: RawSearchHit[] = [];
  let searchErrors = 0;
  for (const q of acceptedQueries) {
    try {
      const hits = await executeWebSearch(searchCfg.provider, searchCfg.key, q);
      allHits.push(...hits);
    } catch {
      searchErrors += 1;
    }
  }

  if (allHits.length === 0 && searchErrors === acceptedQueries.length) {
    const res: WebContextResult = {
      status: "error",
      doc_type: docType,
      organisation: safeFields.organisation,
      provider: searchCfg.provider,
      queries: acceptedQueries,
      findings: [],
      conflicts: [],
      cached: false,
      fetched_at_ist: null,
      message: "The web search provider returned an error for all queries. Please retry in a moment.",
    };
    return NextResponse.json(res, { status: 502 });
  }

  // Step 4: Rank official sources first; exclude low-trust blogs/forums/news
  const ranked = rankSearchResults(allHits, safeFields.organisation, false).slice(0, 4);
  if (ranked.length === 0) {
    const emptyRes: WebContextResult = {
      status: "empty",
      doc_type: docType,
      organisation: safeFields.organisation,
      provider: searchCfg.provider,
      queries: acceptedQueries,
      findings: [],
      conflicts: [],
      cached: false,
      fetched_at_ist: formatIstTimestamp(),
      message: "No verified official web context found yet.",
    };
    setCachedWebContext(cacheKey, emptyRes);
    return NextResponse.json(emptyRes, { status: 200 });
  }

  // Step 5: Fetch official pages server-side where permitted and summarize strictly from excerpt
  const now = new Date();
  const ist = formatIstTimestamp(now);
  const findings: WebContextFinding[] = [];

  for (let i = 0; i < ranked.length; i++) {
    const hit = ranked[i];
    const page = await fetchOfficialPageExcerpt(hit.url);
    const sourceText = page.ok && page.text.length > 80 ? page.text : hit.snippet;
    let summary = hit.snippet.slice(0, 260);

    if (sourceText.length > 40) {
      try {
        const sumRes = await callSarvamChat({
          temperature: 0.1,
          maxTokens: 320,
          timeoutMs: 15000,
          messages: [
            {
              role: "system",
              content:
                "Summarize ONLY factual information visible in the provided webpage text relevant to fees, deadlines, payment portals, billing disputes, or insurance renewal steps. Maximum 2 short plain-language sentences. Do NOT invent dates, amounts, phone numbers, or rules not in the text.",
            },
            {
              role: "user",
              content: `Page title: ${hit.title}\nDomain: ${hit.domain}\nExcerpt:\n${sourceText.slice(0, 1800)}`,
            },
          ],
        });
        summary = sumRes.content;
      } catch {
        // Keep grounded snippet if summarization times out
      }
    }

    findings.push({
      id: `${docType}-web-${i + 1}`,
      title: hit.title,
      summary: summary || "Official page found; open the link to verify details.",
      url: hit.url,
      domain: hit.domain,
      source_type: hit.source_type,
      tier: hit.tier,
      rank_score: hit.score,
      query: hit.query,
      fetched_at_iso: now.toISOString(),
      fetched_at_ist: ist,
      page_read: page.ok && page.text.length > 80,
    });
  }

  // Step 6: Deterministic conflict detection (never overwrites document facts)
  const docDeadline =
    (envelope.result.deadline_date as string | null | undefined) ??
    (envelope.result.due_date as string | null | undefined) ??
    (envelope.result.renewal_due_date as string | null | undefined) ??
    null;
  const docAmount =
    (envelope.result.total_amount_inr as number | null | undefined) ??
    (envelope.result.premium_amount_inr as number | null | undefined) ??
    null;

  const conflicts = detectWebConflicts(
    { deadline_date: docDeadline, amount_inr: docAmount },
    findings
  );

  const finalResult: WebContextResult = {
    status: "ok",
    doc_type: docType,
    organisation: safeFields.organisation,
    provider: searchCfg.provider,
    queries: acceptedQueries,
    findings,
    conflicts,
    cached: false,
    fetched_at_ist: ist,
    message:
      conflicts.length > 0
        ? "Official sources found with one or more details that differ from your document. Review before acting."
        : `Found ${findings.length} web source${findings.length === 1 ? "" : "s"} ranked with official domains first.`,
  };

  setCachedWebContext(cacheKey, finalResult);
  return NextResponse.json(finalResult, { status: 200 });
}
