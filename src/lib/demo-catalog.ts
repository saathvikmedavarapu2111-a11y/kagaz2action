import type { DocTypeId } from "./sarvam/types";

export interface DemoDocMeta {
  id: DocTypeId;
  shortLabel: string;
  switcherLabel: string;
  title: string;
  subtitle: string;
  previewImage: string;
  languageTag: string;
  entity: string;
  keyDateLabel: string;
  keyDateValue: string;
  keyAmountLabel: string;
  keyAmountValue: string;
  anomalySentence: string;
  nextAction: string;
  heroSummary: string;
  voicePreviewNote: string;
}

export const DEMO_DOCS: DemoDocMeta[] = [
  {
    id: "college-fee-circular",
    shortLabel: "College Fee Circular",
    switcherLabel: "Fee Circular",
    title: "College Fee / Scholarship Circular",
    subtitle: "Bilingual Hindi + English semester notice with signature verification.",
    previewImage: "/demo-docs/college-fee-circular.png",
    languageTag: "HI + EN",
    entity: "Shree Vidya Institute of Technology",
    keyDateLabel: "Last date",
    keyDateValue: "10 Jan 2027",
    keyAmountLabel: "Total fee",
    keyAmountValue: "₹45,500",
    anomalySentence:
      "The authorized signature block is blank — verify with the Accounts Office before submitting.",
    nextAction:
      "Collect previous semester marks memo and income certificate, confirm the signed copy, and pay before 10 Jan 2027.",
    heroSummary:
      "Reads Hindi and English fee notices, surfaces the deadline and total, and flags a blank signature block before you submit.",
    voicePreviewNote:
      "Hindi & Telugu audio playback is not wired into this screen yet.",
  },
  {
    id: "utility-bill",
    shortLabel: "Electricity Bill",
    switcherLabel: "Utility Bill",
    title: "Electricity Utility Bill",
    subtitle: "Itemized billing cycle checked row by row for exact totals.",
    previewImage: "/demo-docs/utility-bill.png",
    languageTag: "EN",
    entity: "City Power Distribution",
    keyDateLabel: "Due date",
    keyDateValue: "28 Dec 2026",
    keyAmountLabel: "Printed total",
    keyAmountValue: "₹2,650",
    anomalySentence:
      "Charges add up to ₹2,400, but the printed total is ₹2,650 — a ₹250 mismatch.",
    nextAction:
      "Review the four itemized charges and send a billing dispute draft before paying the ₹2,650 printed total.",
    heroSummary:
      "Checks every itemized electricity charge against the printed total so a billing mismatch is caught before you pay.",
    voicePreviewNote:
      "Hindi & Telugu audio playback is not wired into this screen yet.",
  },
  {
    id: "insurance-renewal",
    shortLabel: "Insurance Renewal",
    switcherLabel: "Insurance Renewal",
    title: "Health Insurance Renewal Notice",
    subtitle: "Annual policy notice compared against last year's premium.",
    previewImage: "/demo-docs/insurance-renewal.png",
    languageTag: "EN",
    entity: "Suraksha Health Insurance",
    keyDateLabel: "Renew by",
    keyDateValue: "02 Jan 2027",
    keyAmountLabel: "Renewal premium",
    keyAmountValue: "₹18,450",
    anomalySentence:
      "Renewal premium rose 30% compared to last year (from ₹14,200 to ₹18,450).",
    nextAction:
      "Confirm whether coverage or age-band terms changed and review updated KYC documents before 02 Jan 2027.",
    heroSummary:
      "Compares your renewal notice against last year's printed premium so sudden jumps never slip past unnoticed.",
    voicePreviewNote:
      "Hindi & Telugu audio playback is not wired into this screen yet.",
  },
];
