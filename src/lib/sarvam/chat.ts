export interface SarvamChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface SarvamChatOptions {
  messages: SarvamChatMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  model?: string;
}

export class SarvamConfigError extends Error {
  readonly missingEnv: string[];
  constructor(message: string, missingEnv: string[] = ["SARVAM_API_KEY"]) {
    super(message);
    this.name = "SarvamConfigError";
    this.missingEnv = missingEnv;
  }
}

export class SarvamApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "SarvamApiError";
    this.status = status;
  }
}

export function getSarvamApiKey(): string {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key || key === "your_sarvam_api_subscription_key_here") {
    throw new SarvamConfigError(
      "SARVAM_API_KEY is missing in .env.local. Add a valid Sarvam API key to enable live AI responses.",
      ["SARVAM_API_KEY"]
    );
  }
  return key;
}

export async function callSarvamChat(
  options: SarvamChatOptions
): Promise<{ content: string; model: string }> {
  const apiKey = getSarvamApiKey();
  const model = options.model ?? "sarvam-105b";
  const timeoutMs = options.timeoutMs ?? 30000;
  const maxTokens = Math.max(options.maxTokens ?? 2048, 1200);

  const attempt = async (budget: number) => {
    let res: Response;
    try {
      res = await fetch("https://api.sarvam.ai/v2/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: options.messages,
          temperature: options.temperature ?? 0.2,
          max_tokens: budget,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "TimeoutError"
          ? "Sarvam 105B timed out while generating a response. Please retry."
          : "Could not reach Sarvam 105B API. Check your network and try again.";
      throw new SarvamApiError(msg, 504);
    }

    if (!res.ok) {
      const raw = await res.text().catch(() => "");
      if (res.status === 401 || res.status === 403) {
        throw new SarvamApiError(
          "Sarvam API authentication failed. Please verify SARVAM_API_KEY in .env.local.",
          res.status
        );
      }
      if (res.status === 429) {
        throw new SarvamApiError(
          "Sarvam API rate limit reached. Wait a moment and try again.",
          429
        );
      }
      throw new SarvamApiError(
        `Sarvam API returned HTTP ${res.status}${raw ? `: ${raw.slice(0, 180)}` : ""}`,
        res.status
      );
    }

    return (await res.json()) as {
      model?: string;
      choices?: Array<{
        finish_reason?: string | null;
        message?: { content?: string | null; reasoning_content?: string | null };
      }>;
    };
  };

  let data = await attempt(maxTokens);
  let rawContent = data.choices?.[0]?.message?.content ?? "";
  let cleaned = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

  // Sarvam 105B uses reasoning_content; retry once with larger budget if truncated before content
  if (!cleaned && data.choices?.[0]?.finish_reason === "length" && maxTokens < 3200) {
    data = await attempt(3200);
    rawContent = data.choices?.[0]?.message?.content ?? "";
    cleaned = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  }

  if (!cleaned) {
    throw new SarvamApiError(
      "Sarvam 105B returned an empty answer. Please retry.",
      502
    );
  }

  return {
    content: cleaned,
    model: data.model ?? model,
  };
}
