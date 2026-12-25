"""Capture desktop, scrolled editorial band, mobile, and horizontal-overflow check."""

import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000"
OUT = Path(".design-loop/shots")
OUT.mkdir(parents=True, exist_ok=True)


def main() -> None:
    console_errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")

        # Desktop 1280x800
        page = browser.new_page(viewport={"width": 1280, "height": 800}, device_scale_factor=2)
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.goto(URL, wait_until="networkidle")
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT / "desktop-hero.png"))

        # Check horizontal overflow desktop
        ov_desktop = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")

        # Scroll slowly down to trigger reveal animations before full-page screenshot
        page.evaluate("document.getElementById('supported-docs')?.scrollIntoView({behavior: 'instant'})")
        page.wait_for_timeout(850)
        page.screenshot(path=str(OUT / "desktop-section.png"))

        # Click "Inspect Extract Spike JSON" to capture expanded result state
        btn = page.get_by_role("button", name="Inspect Extract Spike JSON")
        if btn.count() > 0:
            btn.first.scroll_into_view_if_needed()
            btn.first.click()
            page.wait_for_timeout(750)
            page.screenshot(path=str(OUT / "desktop-spike.png"))

        # Reveal all remaining sections for desktop-full.png
        for target_id in ["upload", "how-it-works"]:
            page.evaluate(f"document.getElementById('{target_id}')?.scrollIntoView({{behavior: 'instant'}})")
            page.wait_for_timeout(450)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(500)
        page.screenshot(path=str(OUT / "desktop-full.png"), full_page=True)

        # Mobile 390x844
        m_page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        m_page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        m_page.goto(URL, wait_until="networkidle")
        m_page.wait_for_timeout(600)
        m_page.screenshot(path=str(OUT / "mobile-hero.png"))
        ov_mobile = m_page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
        for target_id in ["supported-docs", "active-doc", "upload", "how-it-works"]:
            m_page.evaluate(f"document.getElementById('{target_id}')?.scrollIntoView({{behavior: 'instant'}})")
            m_page.wait_for_timeout(400)
        m_page.evaluate("window.scrollTo(0, 0)")
        m_page.wait_for_timeout(400)
        m_page.screenshot(path=str(OUT / "mobile-full.png"), full_page=True)

        browser.close()

    print(f"OVERFLOW_DESKTOP={ov_desktop}")
    print(f"OVERFLOW_MOBILE={ov_mobile}")
    print(f"CONSOLE_ERRORS={len(console_errors)}")
    for err in console_errors:
        print("  ERROR:", err)


if __name__ == "__main__":
    main()
