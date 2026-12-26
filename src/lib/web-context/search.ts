import { sanitizeHtmlToText } from "./sanitize";

export interface RawSearchHit {
  title: string;
  url: string;
  snippet: string;
  query: string;
}

export type SearchProviderName = "tavily" | "brave";

export function detectSearchProvider(): {
  provider: SearchProviderName | null;
  key: string | null;
  missingEnv: string[];
} {
  const tavily = process.env.TAVILY_API_KEY?.trim();
  if (tavily && tavily !== "your_tavily_api_key_here") {
    return { provider: "tavily", key: tavily, missingEnv: [] };
  }
  const brave = process.env.BRAVE_SEARCH_API_KEY?.trim();
  if (brave && brave !== "your_brave_search_api_key_here") {
    return { provider: "brave", key: brave, missingEnv: [] };
  }
  return {
    provider: null,
    key: null,
    missingEnv: ["TAVILY_API_KEY", "BRAVE_SEARCH_API_KEY"],
  };
}

export async function executeWebSearch(
  provider: SearchProviderName,
  apiKey: string,
  query: string
): Promise<RawSearchHit[]> {
  if (provider === "tavily") {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: "basic",
        max_results: 6,
        include_raw_content: false,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      throw new Error(`Tavily search failed with HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };
    return (json.results ?? [])
      .filter((r) => typeof r.url === "string" && r.url.startsWith("http"))
      .map((r) => ({
        title: (r.title ?? r.url ?? "").trim(),
        url: r.url!.trim(),
        snippet: (r.content ?? "").trim(),
        query,
      }));
  }

  // Brave Search API
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  url.searchParams.set("q", query);
  url.searchParams.set("count", "6");
  const res = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "X-Subscription-Token": apiKey,
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Brave Search failed with HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    web?: { results?: Array<{ title?: string; url?: string; description?: string }> };
  };
  return (json.web?.results ?? [])
    .filter((r) => typeof r.url === "string" && r.url.startsWith("http"))
    .map((r) => ({
      title: (r.title ?? r.url ?? "").trim(),
      url: r.url!.trim(),
      snippet: (r.description ?? "").trim(),
      query,
    }));
}

export async function fetchOfficialPageExcerpt(
  pageUrl: string
): Promise<{ text: string; ok: boolean }> {
  try {
    const parsed = new URL(pageUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { text: "", ok: false };
    }
    const res = await fetch(pageUrl, {
      headers: {
        "User-Agent": "Kagaz2ActionBot/1.0 (+official-context-reader)",
        Accept: "text/html,application/xhtml+xml,text/plain",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { text: "", ok: false };
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("text/html") && !ct.includes("text/plain")) {
      return { text: "", ok: false };
    }
    const html = await res.text();
    return { text: sanitizeHtmlToText(html, 2200), ok: true };
  } catch {
    return { text: "", ok: false };
  }
}
