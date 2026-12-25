import type {
  CollegeFeeExtraction,
  DocTypeId,
  InsuranceRenewalExtraction,
  SarvamExtractResultEnvelope,
  UtilityBillExtraction,
} from "./types";

const MOCK_NOTICE =
  "MOCK MODE: SARVAM_API_KEY was not found in .env.local. This payload mirrors the documented Sarvam /doc-ai/v1/job/{job_id}/results shape for schema and UI verification only — NOT live API output.";

export function buildMockExtractEnvelope(
  docType: DocTypeId
): SarvamExtractResultEnvelope {
  const now = new Date().toISOString();

  if (docType === "college-fee-circular") {
    const result: CollegeFeeExtraction = {
      institution_name: "Shree Vidya Institute of Technology",
      circular_title:
        "शुल्क जमा करने की सूचना / Fee Submission Circular (B.Tech CSE Sem 6)",
      course_or_semester: "B.Tech CSE Sem 6",
      student_name: null,
      deadline_date: "2027-01-10",
      total_amount_inr: 45500,
      late_fee_inr: 500,
      line_items: [
        { label: "Tuition Fee (शिक्षण शुल्क)", amount_inr: 42000 },
        { label: "Examination Fee (परीक्षा शुल्क)", amount_inr: 2500 },
        { label: "Library Fee (पुस्तकालय शुल्क)", amount_inr: 1000 },
      ],
      required_documents: [
        "Previous semester marks memo",
        "Income certificate",
      ],
      signature_present: false,
      contact: "accounts@svit-demo.edu.in | +91-00000-11204",
    };

    return {
      mode: "mock",
      _mock_notice: MOCK_NOTICE,
      doc_type: docType,
      job_id: "mock-job-college-fee-circular-001",
      type: "extract",
      status: "completed",
      usage: {
        pages_total: 1,
        pages_processed: 1,
        pages_succeeded: 1,
        pages_failed: 0,
      },
      result: result as unknown as Record<string, unknown>,
      annotations: {
        institution_name: {
          confidence: 0.99,
          sources: [{ page_num: 1, filename: "college-fee-circular.pdf", bbox_norm: [0.16, 0.06, 0.84, 0.11] }],
        },
        deadline_date: {
          confidence: 0.97,
          sources: [{ page_num: 1, filename: "college-fee-circular.pdf", bbox_norm: [0.08, 0.56, 0.34, 0.62] }],
        },
        total_amount_inr: {
          confidence: 0.98,
          sources: [{ page_num: 1, filename: "college-fee-circular.pdf", bbox_norm: [0.74, 0.49, 0.92, 0.53] }],
        },
        late_fee_inr: {
          confidence: 0.95,
          sources: [{ page_num: 1, filename: "college-fee-circular.pdf", bbox_norm: [0.38, 0.56, 0.62, 0.62] }],
        },
        student_name: {
          confidence: 0,
          sources: [],
        },
        signature_present: {
          confidence: 0.94,
          sources: [{ page_num: 1, filename: "college-fee-circular.pdf", bbox_norm: [0.62, 0.78, 0.92, 0.85] }],
        },
      },
      schema_path: "schemas/college-fee-circular.schema.json",
      source_file: "demo-docs/college-fee-circular.pdf",
      fetched_at: now,
    };
  }

  if (docType === "utility-bill") {
    const result: UtilityBillExtraction = {
      provider_name: "City Power Distribution",
      consumer_name: "A. Kumar",
      account_number: "104882736",
      bill_period: "Nov–Dec 2026",
      due_date: "2026-12-28",
      total_amount_inr: 2650,
      late_fee_inr: null,
      units_consumed: 412,
      line_items: [
        { label: "Energy Charges", amount_inr: 1840 },
        { label: "Fixed Charges", amount_inr: 320 },
        { label: "Electricity Duty", amount_inr: 150 },
        { label: "Meter Rent", amount_inr: 90 },
      ],
      contact: "billing@citypower-demo.example | 1800-000-2026",
    };

    return {
      mode: "mock",
      _mock_notice: MOCK_NOTICE,
      doc_type: docType,
      job_id: "mock-job-utility-bill-001",
      type: "extract",
      status: "completed",
      usage: {
        pages_total: 1,
        pages_processed: 1,
        pages_succeeded: 1,
        pages_failed: 0,
      },
      result: result as unknown as Record<string, unknown>,
      annotations: {
        provider_name: {
          confidence: 0.99,
          sources: [{ page_num: 1, filename: "utility-bill.pdf", bbox_norm: [0.06, 0.06, 0.56, 0.11] }],
        },
        account_number: {
          confidence: 0.99,
          sources: [{ page_num: 1, filename: "utility-bill.pdf", bbox_norm: [0.24, 0.18, 0.45, 0.21] }],
        },
        due_date: {
          confidence: 0.97,
          sources: [{ page_num: 1, filename: "utility-bill.pdf", bbox_norm: [0.72, 0.22, 0.92, 0.25] }],
        },
        total_amount_inr: {
          confidence: 0.98,
          sources: [{ page_num: 1, filename: "utility-bill.pdf", bbox_norm: [0.72, 0.55, 0.92, 0.62] }],
        },
        late_fee_inr: {
          confidence: 0,
          sources: [],
        },
      },
      schema_path: "schemas/utility-bill.schema.json",
      source_file: "demo-docs/utility-bill.pdf",
      fetched_at: now,
    };
  }

  const result: InsuranceRenewalExtraction = {
    insurer_name: "Suraksha Health Insurance",
    policy_holder_name: "R. Sharma",
    policy_number: "SH-8841207",
    policy_type: "Family Floater",
    renewal_due_date: "2027-01-02",
    premium_amount_inr: 18450,
    previous_premium_inr: 14200,
    coverage_amount_inr: 500000,
    required_documents: [
      "Copy of existing policy schedule (SH-8841207)",
      "Updated KYC proof (if address or nominee details changed)",
    ],
    contact: "renewals@suraksha-demo.example | 1800-000-8841",
  };

  return {
    mode: "mock",
    _mock_notice: MOCK_NOTICE,
    doc_type: docType,
    job_id: "mock-job-insurance-renewal-001",
    type: "extract",
    status: "completed",
    usage: {
      pages_total: 1,
      pages_processed: 1,
      pages_succeeded: 1,
      pages_failed: 0,
    },
    result: result as unknown as Record<string, unknown>,
    annotations: {
      insurer_name: {
        confidence: 0.99,
        sources: [{ page_num: 1, filename: "insurance-renewal.pdf", bbox_norm: [0.06, 0.06, 0.62, 0.11] }],
      },
      policy_number: {
        confidence: 0.99,
        sources: [{ page_num: 1, filename: "insurance-renewal.pdf", bbox_norm: [0.08, 0.25, 0.30, 0.30] }],
      },
      renewal_due_date: {
        confidence: 0.97,
        sources: [{ page_num: 1, filename: "insurance-renewal.pdf", bbox_norm: [0.08, 0.56, 0.38, 0.62] }],
      },
      premium_amount_inr: {
        confidence: 0.98,
        sources: [{ page_num: 1, filename: "insurance-renewal.pdf", bbox_norm: [0.70, 0.45, 0.92, 0.50] }],
      },
      previous_premium_inr: {
        confidence: 0.96,
        sources: [{ page_num: 1, filename: "insurance-renewal.pdf", bbox_norm: [0.70, 0.39, 0.92, 0.44] }],
      },
    },
    schema_path: "schemas/insurance-renewal.schema.json",
    source_file: "demo-docs/insurance-renewal.pdf",
    fetched_at: now,
  };
}
