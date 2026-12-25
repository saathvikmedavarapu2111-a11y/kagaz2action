"""Comprehensive verification screenshots for Day 1 UI Fix Pass:
- 1280x800: hero, hero switched, supported-docs, demo empty, demo loaded (highlights), upload, core loop, footer
- 1080x800: nav single-row wrap check
- 390x844: mobile hero, mobile menu, mobile full
"""

import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3058"
OUT = Path(".design-loop/shots-fix")
OUT.mkdir(parents=True, exist_ok=True)


def main() -> None:
    console_errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")

        # --- Desktop 1280x800 ---
        page = browser.new_page(viewport={"width": 1280, "height": 800}, device_scale_factor=2)
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.goto(URL, wait_until="networkidle")
        page.wait_for_timeout(500)
        page.screenshot(path=str(OUT / "desktop-hero.png"))
        ov_desktop = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")

        # Click switcher next arrow -> Utility Bill should visibly appear in hero
        page.get_by_role("button", name="Next document type").click()
        page.wait_for_timeout(450)
        page.screenshot(path=str(OUT / "desktop-hero-switched.png"))
        page.get_by_role("button", name="Previous document type").click()
        page.wait_for_timeout(300)

        # Supported docs (verify ALL 3 cards visible by default!)
        page.evaluate("document.getElementById('supported-docs')?.scrollIntoView({behavior: 'instant'})")
        page.wait_for_timeout(350)
        page.screenshot(path=str(OUT / "desktop-supported.png"))

        # Demo section empty state
        page.evaluate("document.getElementById('demo')?.scrollIntoView({behavior: 'instant'})")
        page.wait_for_timeout(350)
        page.screenshot(path=str(OUT / "desktop-demo-empty.png"))

        # Click Load verified task -> real highlight boxes + plain-language Verified task card
        page.get_by_role("button", name="Load verified task").click()
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT / "desktop-demo-loaded.png"))

        # Upload & privacy
        page.evaluate("document.getElementById('upload')?.scrollIntoView({behavior: 'instant'})")
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "desktop-upload.png"))

        # Core loop + footer
        page.evaluate("document.getElementById('how-it-works')?.scrollIntoView({behavior: 'instant'})")
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "desktop-loop-footer.png"))

        # --- 1080x800 nav single-row check ---
        p1080 = browser.new_page(viewport={"width": 1080, "height": 800}, device_scale_factor=2)
        p1080.goto(URL, wait_until="networkidle")
        p1080.wait_for_timeout(300)
        nav_height = p1080.evaluate("document.querySelector('header nav')?.getBoundingClientRect().height ?? 0")
        ov_1080 = p1080.evaluate("document.documentElement.scrollWidth > window.innerWidth")
        p1080.screenshot(path=str(OUT / "desktop-1080-nav.png"))

        # --- Mobile 390x844 ---
        m = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        m.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        m.goto(URL, wait_until="networkidle")
        m.wait_for_timeout(450)
        m.screenshot(path=str(OUT / "mobile-hero.png"))
        ov_mobile = m.evaluate("document.documentElement.scrollWidth > window.innerWidth")

        # Mobile menu open
        m.get_by_role("button", name="Toggle navigation menu").click()
        m.wait_for_timeout(250)
        m.screenshot(path=str(OUT / "mobile-menu.png"))
        m.get_by_role("button", name="Toggle navigation menu").click()

        m.screenshot(path=str(OUT / "mobile-full.png"), full_page=True)

        browser.close()

    print(f"OVERFLOW_DESKTOP={ov_desktop}")
    print(f"OVERFLOW_1080={ov_1080}")
    print(f"NAV_HEIGHT_1080={nav_height}")
    print(f"OVERFLOW_MOBILE={ov_mobile}")
    print(f"CONSOLE_ERRORS={len(console_errors)}")
    for e in console_errors:
        print("  ERROR:", e)


if __name__ == "__main__":
    main()
