export type DocTypeId =
  | "college-fee-circular"
  | "utility-bill"
  | "insurance-renewal";

export type DeadlineStatus = "confirmed" | "extracted" | "estimated" | "unknown";

export interface SourceBox {
  page_num: number;
  document_id?: string;
  filename?: string;
  /** Normalized bounding box [x1, y1, x2, y2] in [0, 1]. */
  bbox_norm: [number, number, number, number];
}

export interface FieldAnnotation {
  confidence: number;
  sources: SourceBox[];
}

export interface LineItem {
  label: string;
  amount_inr: number | null;
}

export interface CollegeFeeExtraction {
  institution_name: string | null;
  circular_title: string | null;
  course_or_semester: string | null;
  student_name: string | null;
  deadline_date: string | null;
  total_amount_inr: number | null;
  late_fee_inr: number | null;
  line_items: LineItem[];
  required_documents: string[];
  signature_present: boolean;
  contact: string | null;
}

export interface UtilityBillExtraction {
  provider_name: string | null;
  consumer_name: string | null;
  account_number: string | null;
  bill_period: string | null;
  due_date: string | null;
  total_amount_inr: number | null;
  late_fee_inr: number | null;
  units_consumed: number | null;
  line_items: LineItem[];
  contact: string | null;
}

export interface InsuranceRenewalExtraction {
  insurer_name: string | null;
  policy_holder_name: string | null;
  policy_number: string | null;
  policy_type: string | null;
  renewal_due_date: string | null;
  premium_amount_inr: number | null;
  previous_premium_inr: number | null;
  coverage_amount_inr: number | null;
  required_documents: string[];
  contact: string | null;
}

export type AnyExtraction =
  | CollegeFeeExtraction
  | UtilityBillExtraction
  | InsuranceRenewalExtraction;

/**
 * Mirrors Sarvam Document AI Extract response:
 * GET https://api.sarvam.ai/doc-ai/v1/job/{job_id}/results
 */
export interface SarvamExtractResultEnvelope<T = Record<string, unknown>> {
  mode: "live" | "mock";
  _mock_notice?: string;
  doc_type: DocTypeId;
  job_id: string;
  type: "extract";
  status: "completed" | "partially_completed" | "failed" | "rejected";
  usage: {
    pages_total: number;
    pages_processed: number;
    pages_succeeded: number;
    pages_failed: number;
  };
  result: T;
  annotations: Record<string, FieldAnnotation | unknown>;
  schema_path: string;
  source_file: string;
  fetched_at: string;
}
