"""Open the standalone edition offline and test the compact touch layout."""

from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os
from playwright.sync_api import TimeoutError as BrowserTimeout

capture = os.getenv("CAPTURE")
url = (
    Path(__file__).absolute().parents[1] / "frontend" / "Punju-Fight-Solo.html"
).as_uri()
with sync_playwright() as w:
    browser = w.chromium.launch(
        executable_path=os.getenv("CHROMIUM"), args=["--enable-unsafe-swiftshader"]
    )
    page = browser.new_context(
        is_mobile=True,
        has_touch=True,
        viewport={"width": 390, "height": 844},
        offline=True,
    ).new_page()
    page.on("pageerror", lambda e: print("JS error:", e))
    page.set_default_timeout(30000)
    expect.set_options(timeout=60000)
    page.goto(url)

    def shot(name):
        if capture:
            page.screenshot(path=capture + "/" + name + ".jpg", type="jpeg", quality=84)

    def tap(label):
        page.get_by_role("button", name=label, exact=True).tap()

    tap("Next")
    expect(page.locator(".fighter-line h3")).to_have_text("Erra Dega")
    tap("Hard")
    tap("Graphics · High")
    tap("తెలుగు")
    expect(page.locator("html")).to_have_attribute("lang", "te")
    shot("telugu")
    tap("EN")
    tap("Arena selection")
    page.locator('[data-venue="4"]').tap()
    expect(page.locator('.panorama[data-arena="4"] canvas')).to_be_visible()
    tap("Choose arena")
    tap("Start practice")
    expect(page.locator(".world")).to_have_attribute("data-arena", "4", timeout=30000)
    expect(page.locator(".joystick")).to_be_visible()
    expect(page.locator(".actions .act")).to_have_count(11)
    shot("mobile")
    tap("Attack")
    expect(page.locator(".act.a0 b")).to_be_visible(timeout=9000)
    page.set_viewport_size({"width": 844, "height": 390})
    shot("landscape")
    # Hard AI may finish the match while the phone rotates or a screenshot is taken.
    if not page.locator(".victory").count():
        try:
            page.locator(".match .quit").tap(timeout=5000)
            page.locator(".veil button").last.tap(timeout=5000)
        except BrowserTimeout:
            expect(page.locator(".victory")).to_be_visible(timeout=4000)
    if page.locator(".victory").count():
        tap("Return to lobby")
    expect(page.locator(".training")).to_be_visible()
    print(
        "PASS: offline file, 390x844 and 844x390 touch controls, Telugu, Hard and attack cooldown"
    )
    browser.close()
