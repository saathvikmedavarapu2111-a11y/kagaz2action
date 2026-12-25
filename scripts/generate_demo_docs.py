"""Generate 3 synthetic fictional Indian demo documents as crisp A4 PDFs + PNGs.

Requires: python3 playwright (chromium).
Outputs:
  demo-docs/college-fee-circular.pdf (+ .png)
  demo-docs/utility-bill.pdf (+ .png)
  demo-docs/insurance-renewal.pdf (+ .png)
  public/demo-docs/*.png (UI preview copies)
"""

from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "demo-docs"
PUB_DIR = ROOT / "public" / "demo-docs"

BASE_CSS = """
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
body {
  margin: 0;
  width: 794px;
  min-height: 1123px;
  background: #ffffff;
  color: #111827;
  font-family: "Kohinoor Devanagari", "Devanagari MT", "Helvetica Neue", Arial, sans-serif;
  padding: 46px 52px 38px;
  position: relative;
}
.demo-badge {
  position: absolute;
  top: 16px;
  right: 52px;
  font-family: Menlo, monospace;
  font-size: 9px;
  letter-spacing: 0.1em;
  color: #6b7280;
  border: 1px solid #d1d5db;
  padding: 2px 6px;
  text-transform: uppercase;
}
.hairline {
  border: 0;
  border-top: 1px solid #111827;
  margin: 14px 0;
}
.thin-line {
  border: 0;
  border-top: 1px solid #d1d5db;
  margin: 12px 0;
}
.kicker {
  font-family: Menlo, monospace;
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #4b5563;
}
table {
  width: 100%;
  border-collapse: collapse;
  margin-top: 12px;
  font-size: 13px;
}
th, td {
  border: 1px solid #cbd5e1;
  padding: 9px 12px;
  text-align: left;
}
th {
  background: #f1f5f9;
  font-weight: 600;
  font-size: 11.5px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
td.num, th.num {
  text-align: right;
  font-family: Menlo, "SF Mono", monospace;
  white-space: nowrap;
}
.footer {
  position: absolute;
  bottom: 24px;
  left: 52px;
  right: 52px;
  border-top: 1px solid #e5e7eb;
  padding-top: 8px;
  font-size: 10px;
  color: #6b7280;
  display: flex;
  justify-content: space-between;
}
"""

COLLEGE_FEE_HTML = f"""<!doctype html>
<html lang="hi">
<head>
<meta charset="utf-8" />
<style>
{BASE_CSS}
.inst-header {{
  text-align: center;
  border-bottom: 2px solid #0f172a;
  padding-bottom: 14px;
  margin-top: 10px;
}}
.inst-name {{
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 0.01em;
  margin: 0;
}}
.inst-hi {{
  font-size: 16px;
  font-weight: 600;
  color: #1f2937;
  margin: 4px 0 6px;
}}
.inst-sub {{
  font-size: 11px;
  color: #4b5563;
}}
.meta-row {{
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  margin: 14px 0 18px;
  font-family: Menlo, monospace;
}}
.title-box {{
  background: #f8fafc;
  border-left: 3px solid #0f172a;
  padding: 12px 16px;
  margin-bottom: 18px;
}}
.title-box h1 {{
  font-size: 17px;
  margin: 0 0 4px;
}}
.title-box p {{
  font-size: 13px;
  margin: 0;
  color: #374151;
}}
.prose {{
  font-size: 13.5px;
  line-height: 1.65;
  margin: 12px 0;
}}
.deadline-strip {{
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin: 20px 0;
}}
.stat-cell {{
  flex: 1;
  border: 1px solid #cbd5e1;
  padding: 12px 14px;
  background: #f8fafc;
}}
.stat-label {{
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #4b5563;
  font-family: Menlo, monospace;
}}
.stat-val {{
  font-size: 17px;
  font-weight: 700;
  margin-top: 4px;
  color: #0f172a;
}}
.req-list {{
  margin: 8px 0 0;
  padding-left: 20px;
  font-size: 13.5px;
  line-height: 1.75;
}}
.sig-row {{
  display: flex;
  justify-content: space-between;
  margin-top: 64px;
  align-items: flex-end;
}}
.sig-block {{
  width: 240px;
  text-align: center;
}}
.sig-space {{
  height: 54px;
  border: 1px dashed #cbd5e1;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  color: #9ca3af;
  font-family: Menlo, monospace;
}}
.sig-line {{
  border-top: 1px solid #111827;
  padding-top: 6px;
  font-size: 12px;
  font-weight: 600;
}}
.sig-role {{
  font-size: 11px;
  color: #4b5563;
}}
</style>
</head>
<body>
  <div class="demo-badge">Synthetic Demo Document</div>
  <div class="inst-header">
    <p class="inst-name">SHREE VIDYA INSTITUTE OF TECHNOLOGY</p>
    <p class="inst-hi">श्री विद्या प्रौद्योगिकी संस्थान</p>
    <p class="inst-sub">Autonomous Engineering College &middot; Sector 14, Vidya Nagar &middot; Fictional Campus</p>
  </div>

  <div class="meta-row">
    <span>REF: SVIT/FEE/2026-27/SEM6-042</span>
    <span>DATE: 20 DEC 2026</span>
  </div>

  <div class="title-box">
    <h1>शुल्क जमा करने की सूचना / Fee Submission Circular (B.Tech CSE Sem 6)</h1>
    <p>शैक्षणिक सत्र 2026–27 &middot; Academic Session 2026–27</p>
  </div>

  <p class="prose">
    <strong>विषय:</strong> बी.टेक सीएसई सेमेस्टर 6 (<strong>B.Tech CSE Sem 6</strong>) के सभी नियमित छात्रों को सूचित किया जाता है कि सेमेस्टर शुल्क निर्धारित अंतिम तिथि तक अनिवार्य रूप से जमा करें।
  </p>
  <p class="prose">
    All regular students of <strong>B.Tech CSE Semester 6</strong> are informed that the semester fee below must be paid at the Accounts Office or official student portal before the deadline.
  </p>

  <table>
    <thead>
      <tr>
        <th style="width: 56px;">S.No.</th>
        <th>Fee Component / शुल्क विवरण</th>
        <th class="num" style="width: 150px;">Amount (INR)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>1</td>
        <td>Tuition Fee (शिक्षण शुल्क)</td>
        <td class="num">42,000</td>
      </tr>
      <tr>
        <td>2</td>
        <td>Examination Fee (परीक्षा शुल्क)</td>
        <td class="num">2,500</td>
      </tr>
      <tr>
        <td>3</td>
        <td>Library Fee (पुस्तकालय शुल्क)</td>
        <td class="num">1,000</td>
      </tr>
      <tr style="background:#f1f5f9; font-weight:700;">
        <td></td>
        <td>Total Payable / कुल देय राशि</td>
        <td class="num">&#8377;45,500</td>
      </tr>
    </tbody>
  </table>

  <div class="deadline-strip">
    <div class="stat-cell">
      <div class="stat-label">Last Date / अंतिम तिथि</div>
      <div class="stat-val">10 Jan 2027</div>
    </div>
    <div class="stat-cell">
      <div class="stat-label">Late Fee / विलंब शुल्क</div>
      <div class="stat-val">&#8377;500</div>
    </div>
    <div class="stat-cell">
      <div class="stat-label">Course / कक्षा</div>
      <div class="stat-val" style="font-size:15px;">B.Tech CSE Sem 6</div>
    </div>
  </div>

  <p class="kicker" style="margin-top:20px;">Required Documents / आवश्यक दस्तावेज़</p>
  <ul class="req-list">
    <li>Previous semester marks memo (पिछले सेमेस्टर की अंक तालिका)</li>
    <li>Income certificate (आय प्रमाण पत्र — applicable for scholarship / fee concession)</li>
  </ul>

  <p class="prose" style="margin-top:18px; font-size:12.5px; color:#374151;">
    <strong>संपर्क / Contact:</strong> Accounts Office, Room 104, Admin Block &middot; Email: accounts@svit-demo.edu.in &middot; Phone: +91-00000-11204
  </p>

  <div class="sig-row">
    <div style="font-size:11.5px; color:#4b5563;">
      Copy to:<br/>
      1. Notice Board (CSE Dept.)<br/>
      2. Scholarship Cell<br/>
      3. Accounts Office File
    </div>
    <div class="sig-block">
      <div class="sig-space"></div>
      <div class="sig-line">Authorized Signatory / अधिकृत हस्ताक्षर</div>
      <div class="sig-role">Registrar / कुलसचिव, SVIT</div>
    </div>
  </div>

  <div class="footer">
    <span>Kagaz2Action Demo Corpus &middot; Fictional Institution</span>
    <span>Page 1 of 1</span>
  </div>
</body>
</html>
"""

UTILITY_BILL_HTML = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
{BASE_CSS}
.bill-header {{
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  border-bottom: 2px solid #0f172a;
  padding-bottom: 14px;
  margin-top: 10px;
}}
.brand {{
  font-size: 22px;
  font-weight: 700;
  margin: 0;
  letter-spacing: -0.01em;
}}
.brand-sub {{
  font-size: 11px;
  color: #4b5563;
  margin-top: 3px;
}}
.bill-tag {{
  text-align: right;
  font-family: Menlo, monospace;
}}
.bill-tag h1 {{
  font-size: 15px;
  margin: 0;
  letter-spacing: 0.04em;
}}
.bill-tag p {{
  font-size: 11px;
  color: #4b5563;
  margin: 4px 0 0;
}}
.grid-2 {{
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-top: 18px;
}}
.box {{
  border: 1px solid #cbd5e1;
  padding: 12px 14px;
}}
.box-row {{
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
  padding: 4px 0;
  border-bottom: 1px solid #f1f5f9;
}}
.box-row:last-child {{
  border-bottom: 0;
}}
.box-row span.k {{
  color: #4b5563;
}}
.box-row span.v {{
  font-weight: 600;
  font-family: Menlo, monospace;
}}
.total-banner {{
  margin-top: 18px;
  background: #0f172a;
  color: #ffffff;
  padding: 16px 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}}
.total-banner .lbl {{
  font-family: Menlo, monospace;
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #cbd5e1;
}}
.total-banner .amt {{
  font-family: Menlo, monospace;
  font-size: 26px;
  font-weight: 700;
}}
.note-box {{
  margin-top: 22px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  padding: 12px 14px;
  font-size: 12px;
  line-height: 1.6;
  color: #374151;
}}
</style>
</head>
<body>
  <div class="demo-badge">Synthetic Demo Document</div>
  <div class="bill-header">
    <div>
      <p class="brand">CITY POWER DISTRIBUTION</p>
      <p class="brand-sub">Municipal Electricity Supply Utility &middot; Fictional Demo Provider</p>
    </div>
    <div class="bill-tag">
      <h1>ELECTRICITY BILL</h1>
      <p>BILL NO: CPD/2026/12/88492</p>
    </div>
  </div>

  <div class="grid-2">
    <div class="box">
      <div class="kicker" style="margin-bottom:6px;">Consumer Details</div>
      <div class="box-row"><span class="k">Consumer Name</span><span class="v">A. Kumar</span></div>
      <div class="box-row"><span class="k">Account Number</span><span class="v">104882736</span></div>
      <div class="box-row"><span class="k">Address</span><span class="v" style="font-family:inherit;font-weight:500;">Flat 204, Demo Residency</span></div>
      <div class="box-row"><span class="k">Tariff Category</span><span class="v">LT-1 Domestic</span></div>
    </div>
    <div class="box">
      <div class="kicker" style="margin-bottom:6px;">Billing Cycle Summary</div>
      <div class="box-row"><span class="k">Bill Period</span><span class="v">Nov–Dec 2026</span></div>
      <div class="box-row"><span class="k">Bill Date</span><span class="v">18 Dec 2026</span></div>
      <div class="box-row"><span class="k">Due Date</span><span class="v">28 Dec 2026</span></div>
      <div class="box-row"><span class="k">Units Consumed</span><span class="v">412 kWh</span></div>
    </div>
  </div>

  <p class="kicker" style="margin-top:26px;">Itemized Charge Breakdown</p>
  <table>
    <thead>
      <tr>
        <th style="width: 56px;">Code</th>
        <th>Charge Description</th>
        <th>Basis</th>
        <th class="num" style="width: 150px;">Amount (INR)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td style="font-family:Menlo,monospace;">CHG-01</td>
        <td>Energy Charges</td>
        <td>412 units</td>
        <td class="num">1,840</td>
      </tr>
      <tr>
        <td style="font-family:Menlo,monospace;">CHG-02</td>
        <td>Fixed Charges</td>
        <td>Sanctioned load 4 kW</td>
        <td class="num">320</td>
      </tr>
      <tr>
        <td style="font-family:Menlo,monospace;">CHG-03</td>
        <td>Electricity Duty</td>
        <td>State levy</td>
        <td class="num">150</td>
      </tr>
      <tr>
        <td style="font-family:Menlo,monospace;">CHG-04</td>
        <td>Meter Rent</td>
        <td>Bi-monthly rental</td>
        <td class="num">90</td>
      </tr>
      <tr style="background:#f8fafc; font-weight:700;">
        <td></td>
        <td colspan="2">Total Payable Amount (Printed)</td>
        <td class="num">&#8377;2,650</td>
      </tr>
    </tbody>
  </table>

  <div class="total-banner">
    <div>
      <div class="lbl">Printed Total Amount Due</div>
      <div style="font-size:12px; color:#e2e8f0; margin-top:4px;">Due Date: 28 Dec 2026 &middot; Account 104882736</div>
    </div>
    <div class="amt">&#8377;2,650</div>
  </div>

  <div class="note-box">
    <strong>Payment &amp; Billing Notice:</strong> Payments received after the due date (28 Dec 2026) may attract a late payment surcharge as per tariff schedule. For billing disputes or meter verification, contact Customer Care quoting Account Number <strong>104882736</strong>.<br/>
    <strong>Support Contact:</strong> billing@citypower-demo.example &middot; Helpline: 1800-000-2026
  </div>

  <div class="footer">
    <span>Kagaz2Action Demo Corpus &middot; Fictional Utility Provider</span>
    <span>Page 1 of 1</span>
  </div>
</body>
</html>
"""

INSURANCE_HTML = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
{BASE_CSS}
.ins-header {{
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  border-bottom: 2px solid #0f172a;
  padding-bottom: 14px;
  margin-top: 10px;
}}
.ins-brand {{
  font-size: 22px;
  font-weight: 700;
  margin: 0;
}}
.ins-sub {{
  font-size: 11px;
  color: #4b5563;
  margin-top: 3px;
}}
.policy-strip {{
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  margin-top: 20px;
}}
.p-card {{
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  padding: 12px 14px;
}}
.p-card .val {{
  font-size: 16px;
  font-weight: 700;
  margin-top: 4px;
  font-family: Menlo, monospace;
}}
.comparison {{
  margin-top: 22px;
}}
.prose {{
  font-size: 13.5px;
  line-height: 1.65;
  margin: 16px 0;
}}
.req-list {{
  margin: 8px 0 0;
  padding-left: 20px;
  font-size: 13px;
  line-height: 1.75;
}}
</style>
</head>
<body>
  <div class="demo-badge">Synthetic Demo Document</div>
  <div class="ins-header">
    <div>
      <p class="ins-brand">SURAKSHA HEALTH INSURANCE</p>
      <p class="ins-sub">Health Insurance Policy Renewal Notice &middot; Fictional Demo Insurer</p>
    </div>
    <div style="text-align:right; font-family:Menlo,monospace; font-size:11px; color:#4b5563;">
      NOTICE DATE: 15 DEC 2026<br/>
      RENEWAL CYCLE: 2027–28
    </div>
  </div>

  <p class="prose">
    Dear Policy Holder (<strong>R. Sharma</strong>),<br/>
    Your health insurance policy is due for annual renewal. To continue uninterrupted cashless and reimbursement coverage without waiting-period reset, please review the renewal terms below and renew on or before <strong>02 Jan 2027</strong>.
  </p>

  <div class="policy-strip">
    <div class="p-card">
      <div class="kicker">Policy Number</div>
      <div class="val">SH-8841207</div>
    </div>
    <div class="p-card">
      <div class="kicker">Policy Type</div>
      <div class="val" style="font-family:inherit;font-size:15px;">Family Floater</div>
    </div>
    <div class="p-card">
      <div class="kicker">Sum Insured / Cover</div>
      <div class="val">&#8377;5,00,000</div>
    </div>
  </div>

  <div class="comparison">
    <p class="kicker">Renewal Premium Comparison</p>
    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th>Policy Period</th>
          <th class="num" style="width: 170px;">Amount (INR)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Previous Year Premium</td>
          <td>03 Jan 2026 – 02 Jan 2027</td>
          <td class="num">&#8377;14,200</td>
        </tr>
        <tr style="background:#f8fafc; font-weight:700;">
          <td>Current Renewal Premium (Incl. Taxes)</td>
          <td>03 Jan 2027 – 02 Jan 2028</td>
          <td class="num">&#8377;18,450</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="policy-strip" style="grid-template-columns: 1fr 1fr; margin-top: 20px;">
    <div class="p-card" style="border-color:#0f172a; background:#ffffff;">
      <div class="kicker">Renew By / Due Date</div>
      <div class="val" style="font-size:20px;">02 Jan 2027</div>
    </div>
    <div class="p-card" style="border-color:#0f172a; background:#0f172a; color:#ffffff;">
      <div class="kicker" style="color:#cbd5e1;">Renewal Premium Payable</div>
      <div class="val" style="font-size:20px; color:#ffffff;">&#8377;18,450</div>
    </div>
  </div>

  <p class="kicker" style="margin-top:24px;">Documents Required (If Updating Details)</p>
  <ul class="req-list">
    <li>Copy of existing policy schedule (SH-8841207)</li>
    <li>Updated KYC proof (if address or nominee details have changed)</li>
  </ul>

  <p class="prose" style="margin-top:22px; font-size:12.5px; color:#374151; border-top:1px solid #e5e7eb; padding-top:14px;">
    <strong>Renewal Support:</strong> renewals@suraksha-demo.example &middot; Toll-Free Helpline: 1800-000-8841<br/>
    Note: This synthetic document is created solely for hackathon testing and contains no real policy or personal information.
  </p>

  <div class="footer">
    <span>Kagaz2Action Demo Corpus &middot; Fictional Insurer</span>
    <span>Page 1 of 1</span>
  </div>
</body>
</html>
"""

DOCS = [
    ("college-fee-circular", COLLEGE_FEE_HTML),
    ("utility-bill", UTILITY_BILL_HTML),
    ("insurance-renewal", INSURANCE_HTML),
]


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    PUB_DIR.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 794, "height": 1123}, device_scale_factor=2)
        for name, html in DOCS:
            page.set_content(html, wait_until="load")
            pdf_path = OUT_DIR / f"{name}.pdf"
            png_path = OUT_DIR / f"{name}.png"
            pub_png = PUB_DIR / f"{name}.png"
            page.pdf(path=str(pdf_path), format="A4", print_background=True)
            page.screenshot(path=str(png_path), full_page=True)
            shutil.copy2(png_path, pub_png)
            print(f"Generated {pdf_path.name} ({pdf_path.stat().st_size} bytes) & {png_path.name}")
        browser.close()


if __name__ == "__main__":
    main()
