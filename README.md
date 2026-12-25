# Kagaz2Action

> **Atka kagaz, action mein.**
> *Summary nahi deta. Kaam khatam karwata hai.*

A document-to-action tool built for the **Sarvam Year-End Hackathon (25–30 Dec 2026)**, Track **Resolution 05 — Stop Procrastinating**.

---

## 1. The Problem

Important Indian paperwork rarely gets ignored because people do not care. It gets delayed because **reading dense, formal notices and figuring out the next step takes mental energy**.

```mermaid
flowchart LR
  A["Fee Circular / Bill / Notice<br/>lands in WhatsApp or Downloads"] --> B["Dense Hindi / English PDF<br/>hard to scan quickly"]
  B --> C["Postponed for 'later'<br/>no clear checklist"]
  C --> D["Hidden issues missed<br/>blank sign · billing error · jump"]
  D --> E["Late fee, penalty,<br/>or lapsed policy"]
```

---

## 2. Our Solution

Drop one supported document into **Kagaz2Action**. It extracts every fact with page-level proof, flags provable issues, drafts the next action from verified facts only, briefs you in 15 seconds in your own language, and keeps the task open until you attach proof of completion.

```mermaid
flowchart LR
  U["Upload Document<br/>(3 MVP Types)"] --> E["Sarvam Doc AI Extract<br/>fields + confidence + boxes"]
  E --> C["Verify & Flag<br/>deterministic rule checks"]
  C --> D["Draft & 15s Brief<br/>Sarvam 105B + Bulbul TTS"]
  D --> T["Task + Checklist<br/>calendar (.ics) & draft"]
  T --> P["Upload Proof<br/>receipt or confirmation"]
  P --> X["Task Closed"]
```

### Before vs. After

| Without Kagaz2Action | With Kagaz2Action |
| :--- | :--- |
| Dense multi-language PDF sits unread | Key deadline and amount pulled in seconds with source highlight |
| Subtle billing errors or blank signatures slip through | Rule-based anomaly flags caught before you pay or submit |
| Unsure what to write or attach next | Ready-to-review draft message and document checklist |
| Easy to forget after reading once | Open task stays tracked until receipt proof is attached |

---

## 3. Supported MVP Documents (3 Only)

We intentionally stay deep and reliable on three everyday documents instead of claiming to handle "any document."

| Document | Language | Live-Verified Key Facts | Issue Caught |
| :--- | :--- | :--- | :--- |
| **College Fee Circular**<br/>`college-fee-circular.pdf` | Hindi + English | Due `2027-01-10` · Total `₹45,500` · Late fee `₹500` | **Signature block blank** (`signature_present: false`) |
| **Electricity Utility Bill**<br/>`utility-bill.pdf` | English | Due `2026-12-28` · Printed total `₹2,650` · `412` units | **₹250 arithmetic mismatch** (charges sum to `₹2,400`) |
| **Insurance Renewal Notice**<br/>`insurance-renewal.pdf` | English | Renew by `2027-01-02` · Cover `₹5,00,000` | **~30% premium jump** (`₹14,200` → `₹18,450`) |

*All three demo documents are synthetic and fictional — no real personal paperwork is stored or displayed.*

---

## 4. Architecture & Sarvam Stack

All Sarvam API calls live **server-side only**. `SARVAM_API_KEY` stays in `.env.local` and never enters browser code.

```mermaid
flowchart TD
  UI["Next.js App Router UI<br/>Warm Paper Editorial · Mobile-First"]
  API["Next.js Server Routes<br/>(API key stays server-side)"]
  EXT["Sarvam Doc AI Extract<br/>mode: advanced · bbox_norm"]
  LLM["Sarvam 105B<br/>grounded drafts only"]
  TTS["Sarvam Bulbul TTS<br/>bulbul:v4-flash · hi-IN / te-IN"]
  DOC["Local Demo Corpus<br/>3 PDFs + Frozen JSON Schemas"]

  UI --> API
  API --> EXT
  API --> LLM
  API --> TTS
  DOC --> API
  EXT -->|"result + confidence + source boxes"| UI
  LLM -->|"draft + checklist"| UI
  TTS -->|"15s voice brief"| UI
```

---

## 5. Honest Day 1 Status (25 Dec 2026)

| Capability | Status | Evidence |
| :--- | :--- | :--- |
| **Sarvam Doc AI Extract** | Live verified (3/3) | Completed async jobs in `demo-docs/results/*.json` with real `bbox_norm` boxes |
| **Sarvam Bulbul TTS (`bulbul:v4-flash`)** | Live verified (HI + TE) | Hindi (`shubh_enhi_ads`) & Telugu (`kavitha_te_conversation`) `.wav` samples generated |
| **Home UI + Verified Task View** | Built & verified | Warm paperwork hero (`57 KB` WebP), highlight boxes, zoom modal, working file picker |
| **Sarvam 105B draft & checklist** | Next (Day 2) | Model & endpoint verified (`sarvam-105b` on `/v2/chat/completions`) |
| **Voice player, calendar & proof close** | Next (Day 2+) | Scoped after upload wiring and anomaly unit tests |

---

## 6. Non-Negotiable Truth Rules

- **No invented facts:** Every deadline, amount, and clause traces to the document or user confirmation.
- **Missing deadline = `unknown`:** Any user-agreed date is labelled *"Your target"*, never the official deadline.
- **Provable flags only:** Every anomaly comes from a deterministic rule with highlighted evidence.
- **Human stays in control:** No auto-payment, no auto-submission, and no auto-sent emails.
- **Privacy by default:** API key stays server-side; demo corpus uses synthetic data only.
