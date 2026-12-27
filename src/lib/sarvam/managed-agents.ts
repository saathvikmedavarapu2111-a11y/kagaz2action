import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getSarvamApiKey, SarvamApiError } from "./chat";

const DEFAULT_BASE_URL = "https://chat.sarvamclaw.sarvam.ai";
const AGENT_CACHE_FILE = path.join(process.cwd(), ".data", "sarvam-agent.json");

export const MANAGED_AGENT_NAME = "kagaz2action-web-search";
export const MANAGED_AGENT_MODEL = "sarvam-105b";

export const MANAGED_AGENT_INSTRUCTIONS = [
  "You are the official-source web research agent for Kagaz2Action.",
  "Use your built-in web_search tool to find official Indian portals, college websites, electricity board (DISCOM) grievance/payment pages, insurer renewal pages, or government (.gov.in / .nic.in / .ac.in) notices.",
  "Never include personal data or invent URLs, deadlines, amounts, or phone numbers.",
  "Cite every factual claim with its exact source URL from your web search results.",
  "When asked for JSON, return ONLY valid JSON matching the requested schema.",
].join(" ");

export interface ManagedAgentCitation {
  title: string;
  url: string;
}

export interface ManagedAgentTurnResult {
  text: string;
  citations: ManagedAgentCitation[];
  agentId: string;
  conversationId: string;
}

interface CachedAgentInfo {
  agentId: string;
  version: number;
  model: string;
  deployedAt: string;
}

export class SarvamManagedAgentError extends SarvamApiError {
  constructor(message: string, status: number) {
    super(message, status);
    this.name = "SarvamManagedAgentError";
  }
}

function getBaseUrl(): string {
  return (process.env.SARVAM_AGENTS_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(
    /\/+$/,
    ""
  );
}

function buildHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    "X-Panja-Origin": "managed_agents",
    "Content-Type": "application/json",
  };
}

function mapHttpError(status: number, bodyText: string, action: string): SarvamManagedAgentError {
  const snippet = bodyText.trim().slice(0, 220);
  if (status === 402) {
    return new SarvamManagedAgentError(
      "Sarvam Managed Agents credits are empty (HTTP 402). Please add credits to your Sarvam account to run live web search.",
      402
    );
  }
  if (status === 401 || status === 403) {
    return new SarvamManagedAgentError(
      `Sarvam authentication failed during ${action} (HTTP ${status}). Verify SARVAM_API_KEY in .env.local.`,
      status
    );
  }
  if (status === 429) {
    return new SarvamManagedAgentError(
      `Sarvam Managed Agents rate limit hit during ${action} (HTTP 429). Please retry shortly.`,
      429
    );
  }
  return new SarvamManagedAgentError(
    `Sarvam Managed Agents ${action} failed (HTTP ${status})${snippet ? `: ${snippet}` : ""}`,
    status
  );
}

function readCachedAgent(): CachedAgentInfo | null {
  try {
    if (!fs.existsSync(AGENT_CACHE_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(AGENT_CACHE_FILE, "utf8")) as Partial<CachedAgentInfo>;
    if (typeof raw.agentId === "string" && raw.agentId.trim()) {
      return raw as CachedAgentInfo;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedAgent(info: CachedAgentInfo): void {
  fs.mkdirSync(path.dirname(AGENT_CACHE_FILE), { recursive: true });
  fs.writeFileSync(AGENT_CACHE_FILE, JSON.stringify(info, null, 2) + "\n", "utf8");
}

function extractAgentId(payload: Record<string, unknown>): string | null {
  for (const key of ["agentId", "id", "agent_id"]) {
    if (typeof payload[key] === "string" && payload[key]) return payload[key] as string;
  }
  const nested = payload.agent ?? payload.data;
  if (nested && typeof nested === "object") {
    const rec = nested as Record<string, unknown>;
    for (const key of ["agentId", "id", "agent_id"]) {
      if (typeof rec[key] === "string" && rec[key]) return rec[key] as string;
    }
  }
  return null;
}

export async function ensureWebSearchAgent(options?: {
  forceRecreate?: boolean;
}): Promise<CachedAgentInfo> {
  const envAgentId = process.env.SARVAM_AGENT_ID?.trim();
  if (!options?.forceRecreate && envAgentId && envAgentId !== "your_sarvam_agent_id_here") {
    return {
      agentId: envAgentId,
      version: 1,
      model: MANAGED_AGENT_MODEL,
      deployedAt: "env",
    };
  }

  if (!options?.forceRecreate) {
    const cached = readCachedAgent();
    if (cached) return cached;
  }

  const apiKey = getSarvamApiKey();
  const baseUrl = getBaseUrl();
  const headers = buildHeaders(apiKey);

  // 1. Check if an agent with this name already exists on the account
  const listRes = await fetch(`${baseUrl}/v2/agents`, {
    headers: {
      Authorization: headers.Authorization,
      "X-Panja-Origin": headers["X-Panja-Origin"],
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!listRes.ok) {
    throw mapHttpError(listRes.status, await listRes.text().catch(() => ""), "agent list");
  }
  const listJson = (await listRes.json()) as {
    data?: Array<Record<string, unknown>>;
  };
  const existing = (listJson.data ?? []).find(
    (a) => a.name === MANAGED_AGENT_NAME
  );

  let agentId = existing ? extractAgentId(existing) : null;

  // 2. Create agent if not found
  if (!agentId) {
    const createRes = await fetch(`${baseUrl}/v2/agents`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: MANAGED_AGENT_NAME,
        model: MANAGED_AGENT_MODEL,
        instructions: MANAGED_AGENT_INSTRUCTIONS,
        settings: {
          version: 1,
          builtin_tools: {
            web_search: true,
            sandbox: false,
            code_mode: false,
            todo: false,
            schedules: false,
            clarify: false,
            subagents: false,
          },
        },
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!createRes.ok) {
      throw mapHttpError(
        createRes.status,
        await createRes.text().catch(() => ""),
        "agent create"
      );
    }
    const created = (await createRes.json()) as Record<string, unknown>;
    agentId = extractAgentId(created);
    if (!agentId) {
      throw new SarvamManagedAgentError(
        `Agent created but no agentId found in response: ${JSON.stringify(created).slice(0, 240)}`,
        502
      );
    }
  }

  // 3. Save a version (if a version is already saved cleanly, handle idempotently)
  let versionNumber = 1;
  const verRes = await fetch(`${baseUrl}/v2/agents/${agentId}/versions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      note: "Kagaz2Action web_search enabled with sarvam-105b",
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (verRes.ok) {
    const verJson = (await verRes.json().catch(() => ({}))) as Record<string, unknown>;
    const v =
      typeof verJson.version === "number"
        ? verJson.version
        : typeof (verJson.data as Record<string, unknown> | undefined)?.version === "number"
          ? ((verJson.data as Record<string, unknown>).version as number)
          : 1;
    versionNumber = v;
  } else if (verRes.status !== 409 && verRes.status !== 400) {
    throw mapHttpError(
      verRes.status,
      await verRes.text().catch(() => ""),
      "version save"
    );
  }

  // 4. Deploy the version so sessions/turns run against the live deployed agent
  const deployRes = await fetch(`${baseUrl}/v2/agents/${agentId}/deploy`, {
    method: "POST",
    headers,
    body: JSON.stringify({ version: versionNumber }),
    signal: AbortSignal.timeout(20000),
  });
  if (!deployRes.ok) {
    // Fallback: deploy newest saved version with empty payload if explicit version rejected
    const fallbackDeploy = await fetch(`${baseUrl}/v2/agents/${agentId}/deploy`, {
      method: "POST",
      headers,
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(20000),
    });
    if (!fallbackDeploy.ok) {
      throw mapHttpError(
        fallbackDeploy.status,
        await fallbackDeploy.text().catch(() => ""),
        "agent deploy"
      );
    }
  }

  const info: CachedAgentInfo = {
    agentId,
    version: versionNumber,
    model: MANAGED_AGENT_MODEL,
    deployedAt: new Date().toISOString(),
  };
  writeCachedAgent(info);
  return info;
}

function collectCitationsFromObject(obj: unknown, out: ManagedAgentCitation[]): void {
  if (!obj) return;
  if (Array.isArray(obj)) {
    for (const item of obj) collectCitationsFromObject(item, out);
    return;
  }
  if (typeof obj === "object") {
    const rec = obj as Record<string, unknown>;
    if (typeof rec.url === "string" && /^https?:\/\//i.test(rec.url)) {
      out.push({
        title:
          typeof rec.title === "string" && rec.title.trim()
            ? rec.title.trim()
            : rec.url,
        url: rec.url.trim(),
      });
    }
    for (const k of ["citations", "sources", "results", "annotations", "url_citation"]) {
      if (rec[k]) collectCitationsFromObject(rec[k], out);
    }
  }
}

function cleanExtractedUrl(raw: string): string {
  return raw.trim().replace(/[.,;*`"'\]\)]+$/, "");
}

function extractUrlsFromText(text: string): ManagedAgentCitation[] {
  const found: ManagedAgentCitation[] = [];
  const mdRe = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  for (const m of text.matchAll(mdRe)) {
    found.push({ title: m[1].trim(), url: cleanExtractedUrl(m[2]) });
  }
  const bareRe = /https?:\/\/[^\s)>"'\]]+/g;
  for (const m of text.matchAll(bareRe)) {
    const url = cleanExtractedUrl(m[0]);
    if (url.length > 8) found.push({ title: url, url });
  }
  return found;
}

function dedupeCitations(list: ManagedAgentCitation[]): ManagedAgentCitation[] {
  const map = new Map<string, ManagedAgentCitation>();
  for (const item of list) {
    if (!/^https?:\/\//i.test(item.url)) continue;
    const prev = map.get(item.url);
    if (!prev || (prev.title === prev.url && item.title !== item.url)) {
      map.set(item.url, item);
    }
  }
  return Array.from(map.values());
}

export function parseResponsesPayload(
  rawBody: string,
  contentType: string
): { text: string; citations: ManagedAgentCitation[] } {
  const citations: ManagedAgentCitation[] = [];
  const textParts: string[] = [];

  if (contentType.includes("text/event-stream") || rawBody.includes("data:")) {
    let finalFullText = "";
    const lines = rawBody.split(/\r?\n/);
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payloadStr = line.slice(5).trim();
      if (!payloadStr || payloadStr === "[DONE]") continue;
      try {
        const evt = JSON.parse(payloadStr) as Record<string, unknown>;
        collectCitationsFromObject(evt, citations);

        if (evt.type === "text-delta" && typeof evt.delta === "string") {
          textParts.push(evt.delta);
        } else if (
          evt.type === "response.output_text.delta" &&
          typeof evt.delta === "string"
        ) {
          textParts.push(evt.delta);
        } else if (typeof evt.text === "string" && evt.text.trim()) {
          finalFullText = evt.text;
        } else if (
          typeof evt.output_text === "string" &&
          evt.output_text.trim()
        ) {
          finalFullText = evt.output_text;
        } else if (evt.type === "response.completed" && evt.response) {
          const resp = evt.response as Record<string, unknown>;
          if (typeof resp.output_text === "string" && resp.output_text.trim()) {
            finalFullText = resp.output_text;
          }
          collectCitationsFromObject(resp, citations);
        }
      } catch {
        // ignore non-JSON SSE control lines
      }
    }
    const text = (textParts.join("") || finalFullText).trim();
    return {
      text,
      citations: dedupeCitations([...citations, ...extractUrlsFromText(text)]),
    };
  }

  // Plain JSON fallback
  try {
    const json = JSON.parse(rawBody) as Record<string, unknown>;
    collectCitationsFromObject(json, citations);
    let text = "";
    if (typeof json.output_text === "string") {
      text = json.output_text;
    } else if (typeof json.text === "string") {
      text = json.text;
    } else if (Array.isArray(json.output)) {
      for (const item of json.output) {
        if (!item || typeof item !== "object") continue;
        const content = (item as Record<string, unknown>).content;
        if (Array.isArray(content)) {
          for (const part of content) {
            if (part && typeof part === "object") {
              const p = part as Record<string, unknown>;
              if (typeof p.text === "string") text += p.text;
              collectCitationsFromObject(p, citations);
            }
          }
        }
      }
    }
    return {
      text: text.trim(),
      citations: dedupeCitations([...citations, ...extractUrlsFromText(text)]),
    };
  } catch {
    return {
      text: rawBody.trim(),
      citations: dedupeCitations(extractUrlsFromText(rawBody)),
    };
  }
}

export async function runWebSearchTurn(
  prompt: string,
  options?: { timeoutMs?: number }
): Promise<ManagedAgentTurnResult> {
  const apiKey = getSarvamApiKey();
  const baseUrl = getBaseUrl();
  const headers = buildHeaders(apiKey);
  const agent = await ensureWebSearchAgent();

  // 1. Start a session (conversation)
  const convRes = await fetch(`${baseUrl}/v1/conversations`, {
    method: "POST",
    headers,
    body: JSON.stringify({ agentId: agent.agentId }),
    signal: AbortSignal.timeout(15000),
  });
  if (!convRes.ok) {
    throw mapHttpError(
      convRes.status,
      await convRes.text().catch(() => ""),
      "session create"
    );
  }
  const convJson = (await convRes.json()) as Record<string, unknown>;
  const conversationId =
    (typeof convJson.conversationId === "string" && convJson.conversationId) ||
    (typeof convJson.id === "string" && convJson.id) ||
    (typeof convJson.sessionId === "string" && convJson.sessionId) ||
    "";
  if (!conversationId) {
    throw new SarvamManagedAgentError(
      `Session created without conversationId: ${JSON.stringify(convJson).slice(0, 220)}`,
      502
    );
  }

  // 2. Run a turn on the deployed agent (uses built-in web_search)
  let resp: Response;
  try {
    resp = await fetch(`${baseUrl}/v1/responses`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        id: conversationId,
        message: {
          id: crypto.randomUUID(),
          role: "user",
          parts: [{ type: "text", text: prompt }],
        },
      }),
      signal: AbortSignal.timeout(options?.timeoutMs ?? 60000),
    });
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "TimeoutError"
        ? "Sarvam Managed Agent web search timed out. Please retry."
        : "Could not reach Sarvam Managed Agents API.";
    throw new SarvamManagedAgentError(msg, 504);
  }

  if (!resp.ok) {
    throw mapHttpError(
      resp.status,
      await resp.text().catch(() => ""),
      "turn execution"
    );
  }

  const contentType = resp.headers.get("content-type") ?? "";
  const rawBody = await resp.text();
  const parsed = parseResponsesPayload(rawBody, contentType);

  if (!parsed.text) {
    throw new SarvamManagedAgentError(
      `Sarvam Managed Agent returned an empty reply. Raw preview: ${rawBody.slice(0, 240)}`,
      502
    );
  }

  return {
    text: parsed.text,
    citations: parsed.citations,
    agentId: agent.agentId,
    conversationId,
  };
}
