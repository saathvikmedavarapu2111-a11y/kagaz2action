import type { DocTypeId } from "@/lib/sarvam/types";

export type SourceTier = "official_gov" | "official_org" | "official_edu" | "general" | "low_trust";

export type WebContextStatus =
  | "ok"
  | "empty"
  | "setup_required"
  | "error";

export interface WebContextFinding {
  id: string;
  title: string;
  summary: string;
  url: string;
  domain: string;
  source_type: string;
  tier: SourceTier;
  rank_score: number;
  query: string;
  fetched_at_iso: string;
  fetched_at_ist: string;
  page_read: boolean;
}

export interface WebConflict {
  field: "deadline" | "amount";
  document_value: string;
  web_value: string;
  source_url: string;
  source_domain: string;
  message: string;
}

export interface WebContextResult {
  status: WebContextStatus;
  doc_type: DocTypeId;
  organisation: string | null;
  provider: "sarvam-managed-agents" | "tavily" | "brave" | null;
  queries: string[];
  findings: WebContextFinding[];
  conflicts: WebConflict[];
  cached: boolean;
  fetched_at_ist: string | null;
  message: string;
  missing_env?: string[];
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export type AnswerSourceKind =
  | "document"
  | "official_web"
  | "both"
  | "unavailable"
  | "conflict";

export interface ChatApiResponse {
  reply: string;
  source_kind: AnswerSourceKind;
  used_urls: string[];
  conflict_detected: boolean;
  unavailable: boolean;
  model: string;
}
