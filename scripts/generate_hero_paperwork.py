"""Build a warm editorial paperwork hero background from the 3 real synthetic demo docs.

Outputs:
  public/hero-paperwork.webp (< 300 KB, 1920x1080)
"""

import base64
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "public"
TEMP_PNG = ROOT / ".design-loop" / "hero-paperwork-tmp.png"
OUT_WEBP = PUB / "hero-paperwork.webp"

HTML = """<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1920px;
    height: 1080px;
    overflow: hidden;
    background: #2b251f;
  }
  .desk {
    position: relative;
    width: 1920px;
    height: 1080px;
    overflow: hidden;
    /* Warm editorial desk surface: deep warm walnut-umber upper vignette fading into soft parchment */
    background:
      radial-gradient(ellipse 90% 70% at 74% 72%, #e9e1d2 0%, #cfc3ae 46%, #8c7d6b 78%, #3c332b 100%),
      linear-gradient(155deg, #2d2620 0%, #4e4439 40%, #d4c8b5 100%);
  }
  /* Subtle warm paper grain overlay */
  .grain {
    position: absolute;
    inset: 0;
    opacity: 0.08;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 240 240' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    background-size: 240px 240px;
    mix-blend-mode: overlay;
  }
  /* Soft warm daylight beam falling across lower-right papers */
  .sunlight {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse 68% 62% at 72% 68%, rgba(255, 246, 228, 0.42) 0%, rgba(255, 246, 228, 0) 70%),
      linear-gradient(115deg, rgba(24, 20, 16, 0.65) 0%, rgba(24, 20, 16, 0.40) 48%, rgba(24, 20, 16, 0.12) 100%);
  }
  /* Fanned real synthetic demo documents tucked elegantly along lower/right desk */
  .sheet {
    position: absolute;
    background: #fffdf9;
    padding: 8px;
    border-radius: 2px;
    box-shadow:
      0 28px 60px rgba(20, 15, 10, 0.42),
      0 8px 18px rgba(20, 15, 10, 0.25),
      0 1px 0 rgba(255, 255, 255, 0.6) inset;
  }
  .sheet img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    filter: sepia(0.08) contrast(0.98) brightness(0.97);
  }
  .s-insurance {
    width: 480px;
    height: 660px;
    right: 40px;
    bottom: -115px;
    transform: rotate(9deg);
  }
  .s-bill {
    width: 500px;
    height: 680px;
    right: 360px;
    bottom: -145px;
    transform: rotate(-3deg);
  }
  .s-fee {
    width: 540px;
    height: 720px;
    right: 680px;
    bottom: -180px;
    transform: rotate(-10deg);
  }
  /* Subtle warm red ink stamp seal on edge of foreground fee circular */
  .stamp {
    position: absolute;
    right: 22px;
    top: 28px;
    width: 92px;
    height: 92px;
    border: 2.5px solid rgba(180, 54, 40, 0.78);
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    transform: rotate(-14deg);
    opacity: 0.88;
    background: rgba(255, 250, 244, 0.25);
    pointer-events: none;
  }
  .stamp::before {
    content: "PENDING";
    font-family: Menlo, monospace;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: rgba(180, 54, 40, 0.90);
    border-top: 1px solid rgba(180, 54, 40, 0.72);
    border-bottom: 1px solid rgba(180, 54, 40, 0.72);
    padding: 4px 7px;
  }
  /* Ink-circled deadline mark subtle accent on fee circular */
  .ink-ring {
    position: absolute;
    left: 26px;
    top: 418px;
    width: 158px;
    height: 58px;
    border: 2.5px solid rgba(180, 54, 40, 0.84);
    border-radius: 50% 44% 52% 46% / 48% 54% 46% 52%;
    transform: rotate(-2deg);
    pointer-events: none;
  }
  /* Top espresso-ink atmospheric scrim so white headline always passes contrast cleanly */
  .top-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      180deg,
      rgba(26, 21, 17, 0.84) 0%,
      rgba(26, 21, 17, 0.70) 40%,
      rgba(26, 21, 17, 0.24) 72%,
      rgba(24, 19, 15, 0.56) 100%
    );
  }
</style>
</head>
<body>
  <div class="desk">
    <div class="sunlight"></div>

    <div class="sheet s-insurance">
      <img src="{INS_IMG}" alt="" />
    </div>
    <div class="sheet s-bill">
      <img src="{BILL_IMG}" alt="" />
    </div>
    <div class="sheet s-fee">
      <img src="{FEE_IMG}" alt="" />
      <div class="ink-ring"></div>
      <div class="stamp"></div>
    </div>

    <div class="top-scrim"></div>
    <div class="grain"></div>
  </div>
</body>
</html>
"""


def to_data_uri(path: Path) -> str:
    b64 = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def main() -> None:
    TEMP_PNG.parent.mkdir(parents=True, exist_ok=True)
    html = (
        HTML.replace("{FEE_IMG}", to_data_uri(PUB / "demo-docs" / "college-fee-circular.png"))
        .replace("{BILL_IMG}", to_data_uri(PUB / "demo-docs" / "utility-bill.png"))
        .replace("{INS_IMG}", to_data_uri(PUB / "demo-docs" / "insurance-renewal.png"))
    )

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page.set_content(html, wait_until="load")
        page.wait_for_timeout(300)
        page.screenshot(path=str(TEMP_PNG))
        browser.close()

    subprocess.run(
        ["cwebp", "-q", "78", "-m", "6", str(TEMP_PNG), "-o", str(OUT_WEBP)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    TEMP_PNG.unlink(missing_ok=True)

    # Remove old 2MB cold server-cabinet PNG
    old_png = PUB / "hero-bg.png"
    if old_png.exists():
        old_png.unlink()

    print(f"Generated {OUT_WEBP} ({OUT_WEBP.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
