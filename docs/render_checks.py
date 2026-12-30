"""Visual test fixture. Start Vite in frontend on 127.0.0.1 port 5173 first."""

from playwright.sync_api import sync_playwright
import os
from pathlib import Path

target = os.getenv("CAPTURE")
with sync_playwright() as w:
    browser = w.chromium.launch(
        executable_path=os.getenv("CHROMIUM"),
        args=["--enable-unsafe-swiftshader", "--disable-background-timer-throttling"],
    )
    errors = []
    pages = [
        browser.new_context(viewport={"width": 600, "height": 340}).new_page()
        for _ in range(2)
    ]
    for index, page in enumerate(pages):
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "console",
            lambda m: errors.append(m.text[:1500]) if m.type == "error" else None,
        )
        page.goto("http://127.0.0.1:5173/poses.html" + ("?high" if index else ""))
        page.wait_for_function("!!window.paint")
        page.wait_for_selector("canvas")
    for j in range(15):
        action = "special" if j < 10 else ["combo", "boost", "ultimate", "left", "right"][j - 10]
        n = j * 2 if j < 10 else 4
        for i, p in enumerate(pages):
            p.evaluate(
                "args=>window.paint(...args)",
                [n, i, action, i == 1, 23 if j == 10 else 0],
            )
        for i, p in enumerate(pages):
            p.evaluate(
                """()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))"""
            )
            assert p.locator("canvas").evaluate(
                'c=>!c.getContext("webgl2").isContextLost()'
            )
            if target and (i == 1 or j == 0):
                Path(target).mkdir(exist_ok=True)
                p.screenshot(
                    path=str(Path(target) / ("frame" + str(j) + "-" + str(i) + ".jpg")),
                    type="jpeg",
                    quality=90,
                )
        assert not errors, errors[:3]
        print("Rendered", n, n + 1, action, "on both clients", flush=True)
    browser.close()
