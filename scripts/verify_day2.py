"""Capture Day 2 verification screenshots against live running server:
- desktop-closed.png (layout untouched when chat closed)
- desktop-web-context.png (real Sarvam 105B queries + honest setup notice)
- desktop-chat-open.png (cozy floating chatbot with live Sarvam 105B reply)
- mobile-chat-open.png (comfortable bottom sheet on 390x844)
"""

import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3059"
OUT = Path(".design-loop/shots-day2")
OUT.mkdir(parents=True, exist_ok=True)


def main() -> None:
    console_errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")

        # Desktop 1280x800
        page = browser.new_page(viewport={"width": 1280, "height": 800}, device_scale_factor=2)
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.goto(URL, wait_until="networkidle")
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT / "desktop-closed.png"))
        ov_desktop = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")

        # Go to demo, load verified task, and click Check official web
        page.evaluate("document.getElementById('demo')?.scrollIntoView({behavior: 'instant'})")
        page.wait_for_timeout(250)
        page.get_by_role("button", name="Load verified task").click()
        page.wait_for_timeout(500)

        web_btn = page.get_by_role("button", name="Check official web")
        web_btn.scroll_into_view_if_needed()
        web_btn.click()
        # Wait for real Sarvam 105B query generation response
        page.wait_for_timeout(6500)
        page.screenshot(path=str(OUT / "desktop-web-context.png"))

        # Open floating chatbot and ask a real live Sarvam 105B question
        page.get_by_role("button", name="Open document assistant").click()
        page.wait_for_timeout(300)
        page.get_by_role("button", name="What is my deadline?").click()
        page.wait_for_timeout(7500)
        page.screenshot(path=str(OUT / "desktop-chat-open.png"))

        # Mobile 390x844
        m = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        m.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        m.goto(URL, wait_until="networkidle")
        m.wait_for_timeout(350)
        ov_mobile = m.evaluate("document.documentElement.scrollWidth > window.innerWidth")
        m.get_by_role("button", name="Open document assistant").click()
        m.wait_for_timeout(350)
        m.screenshot(path=str(OUT / "mobile-chat-open.png"))

        browser.close()

    print(f"OVERFLOW_DESKTOP={ov_desktop}")
    print(f"OVERFLOW_MOBILE={ov_mobile}")
    print(f"CONSOLE_ERRORS={len(console_errors)}")
    for e in console_errors:
        print("  ERROR:", e)


if __name__ == "__main__":
    main()
