# Kagaz2Action

> **Atka kagaz, action mein.**
> *Summary nahi deta. Kaam khatam karwata hai.*

Built for the **Sarvam Year-End Hackathon (25–30 Dec 2026)**, Track **Resolution 05 — Stop Procrastinating**.

Kagaz2Action helps **students, elderly citizens, and families** finish pending Indian paperwork instead of postponing it until penalties hit. It supports three everyday document types:
1. **College fee / scholarship circulars** (Hindi + English)
2. **Electricity utility bills**
3. **Health insurance renewal notices**

---

## How the Loop Works

```mermaid
flowchart LR
  A["Upload PDF / Image<br/>or pick a Demo Doc"] --> B["Sarvam Document AI Extract<br/>fields + confidence + source boxes"]
  B --> C["Deterministic Checks<br/>blank sign · sum mismatch · jump"]
  C --> D["Sarvam 105B<br/>web context + grounded Q&A"]
  D --> E["Clear Next Action<br/>deadline, checklist & contact"]
```

### What makes it different
- **Source proof on every fact** — toggleable bounding boxes directly on the document image.
- **Provable anomaly flags** — rule-based checks only (never vague guesses or invented deadlines).
- **Grounded, source-labelled answers** — `Ask Kagaz` labels every reply *From your document*, *From the official website*, or *Not found in context*.

---

## Sarvam Products Used (Only 3)

All Sarvam API calls run **server-side only**. Keys never reach the browser.

| Sarvam Product | Model / Mode | What It Does in This App |
| :--- | :--- | :--- |
| **Document AI Extract** | `mode: "advanced"` (async job) | Reads demo & user-uploaded PDFs/images into structured fields, confidence scores, and `bbox_norm` highlight coordinates (`src/lib/sarvam/doc-ai.ts`). *(Supplementary Parse call also runs on upload.)* |
| **Sarvam 105B** | `sarvam-105b` | Powers the grounded **`Ask Kagaz`** chatbot (English, Hindi, Hinglish, Telugu), privacy-safe search query generation (`src/lib/sarvam/chat.ts`), and live official-source web search via **Sarvam Managed Agents** built-in `web_search` (`src/lib/sarvam/managed-agents.ts`). |
| **Bulbul TTS** | `bulbul:v4-flash` | CLI spike verified live for Hindi (`hi-IN`, `shubh_enhi_ads`) and Telugu (`te-IN`, `kavitha_te_conversation`). **Not wired into the UI player yet.** |

---

## Setup & Run Locally

### 1. Install dependencies
```bash
npm install
```

### 2. Configure `.env.local` (key names only — never commit values)
```bash
cp .env.example .env.local
```

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `SARVAM_API_KEY` | **Yes** | Authenticates Document AI Extract, Sarvam 105B chat, Managed Agents `web_search`, and Bulbul CLI spike. |
| `SARVAM_AGENT_ID` | Optional | Reuses an existing deployed Sarvam Managed Agent ID. If omitted, the app auto-creates and caches one in `.data/sarvam-agent.json`. |
| `TAVILY_API_KEY` | Optional | Alternative search provider if not using Sarvam Managed Agents. |
| `BRAVE_SEARCH_API_KEY` | Optional | Alternative search provider if not using Sarvam Managed Agents. |

### 3. Run the app
```bash
npm run dev       # Development server at http://localhost:3000
npm test          # Run 11 unit tests (privacy filter, ranking, conflicts, anomaly rules)
npm run build     # Production build check
npm start         # Serve production build at http://localhost:3000
```

### Optional CLI verification scripts
```bash
npm run spike:extract     # Re-run live Sarvam Document AI Extract on the 3 demo PDFs
npm run spike:websearch   # Smoke test live Sarvam Managed Agents built-in web_search
npm run spike:bulbul      # Generate live Hindi + Telugu .wav samples (saved locally)
```

---

## 90-Second Demo Walkthrough
1. **Hero (`/`):** Read the tagline (*अटका कागज़, एक्शन में।*), switch between the 3 synthetic demo documents (`←` / `→`), and click **Try a demo document**.
2. **Supported documents (`#supported-docs`):** Click **College Fee Circular** (bilingual Hindi + English).
3. **Verified task & source proof (`#demo`):** Inspect the **Document AI** tag, deadline countdown, total `₹45,500`, blank-signature flag, required documents checklist (*What to keep ready*), office contact (*Who to ask*), and toggle **Hide/Show highlights** or **Zoom document**.
4. **Web context (`#demo`):** Click **Check official web** to fetch live official Indian sources ranked by `.gov.in` / `.nic.in` / `.ac.in` via **Sarvam 105B** Managed Agents.
5. **Grounded chatbot (`Ask Kagaz`):** Open the bottom-right launcher, ask *"What is my deadline?"* (labelled *From your document*), then ask something absent like *"What is the hostel mess refund policy?"* (honest *Not found in context*).
6. **Real upload (`#upload`):** Select any fee circular, electricity bill, or insurance PDF/image, pick its type, and click **Read with Sarvam AI ↗** — the Verified task view and `Ask Kagaz` switch to your uploaded document immediately.

---

## Honest Limitations (Current Build)
- **Bulbul voice brief UI:** Hindi & Telugu audio samples are verified via CLI (`npm run spike:bulbul`), but the in-app audio playback button is not wired yet.
- **Task closure with proof:** The follow-up/receipt-upload closure state and multi-task dashboard are not wired yet.
- **Parse ZIP markdown:** The supplementary Document AI Parse call completes, but its `download-url` ZIP is not unpacked yet; Q&A uses extracted structured fields and anomaly analysis.
- **Demo corpus:** All 3 built-in documents are fictional and synthetic. No auto-payment, auto-submission, or auto-sending email is performed.
