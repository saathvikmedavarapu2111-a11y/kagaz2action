"""Render a clean architectural overcast hero background (1920x1194) matching
the tonal calm, horizon geometry, and industrial rhythm of motiveone-211fe8.mp4.

Output: public/hero-bg.png (zero AI artifacts, zero text, cool slate-gray palette).
"""

from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "hero-bg.png"

HTML = """<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1920px;
    height: 1194px;
    overflow: hidden;
    background: #8d97a1;
  }
  .scene {
    position: relative;
    width: 1920px;
    height: 1194px;
    overflow: hidden;
  }
  /* Overcast cool sky (top 40%) */
  .sky {
    position: absolute;
    inset: 0 0 56% 0;
    background:
      linear-gradient(122deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.0) 36%, rgba(255,255,255,0.16) 40%, rgba(255,255,255,0.0) 44%),
      radial-gradient(ellipse 90% 60% at 72% 18%, rgba(205,212,219,0.55) 0%, rgba(145,155,165,0) 70%),
      linear-gradient(180deg, #7f8a96 0%, #8f99a3 46%, #a3aab2 100%);
  }
  /* Subtle architectural concrete wall behind lockers */
  .wall {
    position: absolute;
    left: -10px;
    right: -10px;
    top: 37.5%;
    height: 41%;
    background:
      linear-gradient(90deg, rgba(0,0,0,0.04) 0%, rgba(255,255,255,0.03) 48%, rgba(0,0,0,0.06) 100%),
      linear-gradient(180deg, #8e9297 0%, #9b9fa4 6%, #a4a8ad 55%, #969aa0 100%);
    transform: skewY(0.55deg);
    transform-origin: left top;
    box-shadow: 0 -2px 14px rgba(30,36,44,0.12);
  }
  /* Subtle vertical concrete expansion joints */
  .wall::before {
    content: "";
    position: absolute;
    inset: 0;
    background-image: repeating-linear-gradient(
      90deg,
      transparent 0px,
      transparent 319px,
      rgba(50,56,64,0.05) 319px,
      rgba(50,56,64,0.05) 320px
    );
  }
  /* Smooth concrete courtyard floor */
  .floor {
    position: absolute;
    left: 0;
    right: 0;
    top: 76.5%;
    bottom: 0;
    background:
      radial-gradient(ellipse 85% 45% at 50% 0%, rgba(40,46,54,0.22) 0%, rgba(40,46,54,0) 68%),
      linear-gradient(180deg, #8e9195 0%, #999c9f 28%, #8f9296 100%);
  }
  .floor::before {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: 1px;
    background: rgba(45,50,56,0.22);
  }
  /* Subtle expansion lines on floor */
  .floor-line {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: rgba(50,56,64,0.09);
  }

  /* Subtle directional ground cast shadow + ambient occlusion */
  .cabinet-pad {
    position: absolute;
    left: 250px;
    right: 250px;
    top: 76.2%;
    height: 20px;
    background: linear-gradient(180deg, #252a30 0%, #3d434a 100%);
    box-shadow:
      0 14px 34px rgba(14,18,22,0.42),
      0 42px 80px rgba(14,18,22,0.22),
      -36px 28px 60px rgba(20,24,30,0.18);
    border-radius: 1px;
  }
  .ground-shadow {
    position: absolute;
    left: 190px;
    right: 240px;
    top: 77.6%;
    height: 110px;
    background: linear-gradient(180deg, rgba(24,29,35,0.28) 0%, rgba(24,29,35,0.08) 55%, rgba(24,29,35,0) 100%);
    transform: skewX(-18deg);
    filter: blur(10px);
    pointer-events: none;
  }
  .cabinet-row {
    position: absolute;
    left: 266px;
    right: 266px;
    top: 50.8%;
    height: 25.8%;
    display: flex;
    gap: 3px;
    align-items: flex-end;
  }
  .cab {
    position: relative;
    flex: 1;
    height: 100%;
    background: linear-gradient(180deg, #d7dadc 0%, #cfd2d5 32%, #c3c7cb 100%);
    border-top: 2px solid #e6e9ec;
    border-left: 1px solid rgba(255,255,255,0.45);
    border-right: 1px solid rgba(40,46,54,0.28);
    box-shadow: inset -8px 0 18px rgba(45,52,60,0.06);
  }
  .cab.slim {
    flex: 0.62;
    background: linear-gradient(180deg, #cdd0d3 0%, #c1c5c9 100%);
    height: 98.5%;
  }
  /* Subtle recessed front door & louver panel */
  .cab-frame {
    position: absolute;
    left: 16px;
    right: 16px;
    top: 28px;
    bottom: 22px;
    border: 1px solid rgba(50,56,64,0.20);
    background: linear-gradient(180deg, rgba(255,255,255,0.18) 0%, rgba(0,0,0,0.03) 100%);
  }
  .cab-label {
    position: absolute;
    top: 16px;
    left: 50%;
    transform: translateX(-50%);
    width: 44px;
    height: 6px;
    background: rgba(55,62,70,0.24);
    border-radius: 1px;
  }
  .cab-louver {
    position: absolute;
    left: 50%;
    top: 48px;
    transform: translateX(-50%);
    width: 56%;
    height: 82px;
    background:
      repeating-linear-gradient(
        180deg,
        rgba(60,66,74,0.26) 0px,
        rgba(60,66,74,0.26) 2px,
        transparent 2px,
        transparent 6px
      );
    border: 1px solid rgba(55,60,68,0.2);
  }
  .cab-handle {
    position: absolute;
    right: 16px;
    top: 52%;
    width: 6px;
    height: 28px;
    background: linear-gradient(90deg, #1f2429 0%, #3a4048 100%);
    border-radius: 1px;
  }
  .cab-handle.left {
    right: auto;
    left: 16px;
  }
  .cab-slot {
    position: absolute;
    left: 50%;
    bottom: 26px;
    transform: translateX(-50%);
    width: 46px;
    height: 14px;
    border: 1px solid rgba(45,50,56,0.25);
    background: rgba(45,50,56,0.08);
  }
  .cab-dot {
    position: absolute;
    top: 14px;
    right: 14px;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: rgba(0, 136, 255, 0.55);
  }

  /* Subtle dark steel shadow accents along floor edge (minimalist, calm) */
  .side-pillar {
    position: absolute;
    right: 110px;
    top: 55%;
    width: 110px;
    height: 21.5%;
    background: linear-gradient(90deg, #b8bcc0 0%, #a5a9ae 100%);
    border-left: 1px solid rgba(45,50,56,0.18);
  }

  /* Delicate right-side architectural soft overhang shadow */
  .vignette {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(180deg, rgba(28,34,40,0.34) 0%, rgba(28,34,40,0.08) 28%, rgba(28,34,40,0.12) 60%, rgba(20,24,29,0.44) 100%),
      radial-gradient(ellipse 90% 80% at 50% 44%, rgba(0,0,0,0) 45%, rgba(16,20,25,0.22) 100%);
  }

  /* Ultra-fine photographic film grain */
  .grain {
    position: absolute;
    inset: 0;
    opacity: 0.045;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    background-size: 220px 220px;
    mix-blend-mode: overlay;
  }
</style>
</head>
<body>
  <div class="scene">
    <div class="sky"></div>
    <div class="wall"></div>
    <div class="floor">
      <div class="floor-line" style="left: 22%; transform: skewX(-42deg);"></div>
      <div class="floor-line" style="left: 50%;"></div>
      <div class="floor-line" style="left: 78%; transform: skewX(42deg);"></div>
    </div>

    <div class="side-pillar"></div>
    <div class="ground-shadow"></div>
    <div class="cabinet-pad"></div>
    <div class="cabinet-row">
      <div class="cab"><div class="cab-frame"><div class="cab-label"></div><div class="cab-louver"></div><div class="cab-handle"></div><div class="cab-slot"></div></div></div>
      <div class="cab"><div class="cab-frame"><div class="cab-label"></div><div class="cab-louver"></div><div class="cab-handle left"></div><div class="cab-slot"></div></div></div>
      <div class="cab"><div class="cab-frame"><div class="cab-label"></div><div class="cab-louver"></div><div class="cab-handle"></div><div class="cab-slot"></div></div></div>
      <div class="cab"><div class="cab-frame"><div class="cab-label"></div><div class="cab-louver"></div><div class="cab-handle left"></div><div class="cab-slot"></div></div></div>
      <div class="cab"><div class="cab-frame"><div class="cab-label"></div><div class="cab-louver"></div><div class="cab-handle"></div><div class="cab-slot"></div></div></div>
      <div class="cab"><div class="cab-frame"><div class="cab-label"></div><div class="cab-dot"></div><div class="cab-handle left"></div><div class="cab-slot"></div></div></div>
      <div class="cab slim"><div class="cab-frame" style="left:10px;right:10px;"><div class="cab-handle" style="right:10px;"></div></div></div>
      <div class="cab slim"><div class="cab-frame" style="left:10px;right:10px;"><div class="cab-handle left" style="left:10px;"></div></div></div>
      <div class="cab slim"><div class="cab-frame" style="left:10px;right:10px;"><div class="cab-handle" style="right:10px;"></div></div></div>
    </div>

    <div class="vignette"></div>
    <div class="grain"></div>
  </div>
</body>
</html>
"""


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1920, "height": 1194}, device_scale_factor=1)
        page.set_content(HTML, wait_until="load")
        page.screenshot(path=str(OUT))
        browser.close()
    print(f"Generated {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
