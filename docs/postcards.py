"""Render game world previews. Run from project root with Vite on port 5173."""

from playwright.sync_api import sync_playwright
from pathlib import Path
import os

with sync_playwright() as w:
    browser = w.chromium.launch(
        executable_path=os.getenv("CHROMIUM"), args=["--enable-unsafe-swiftshader"]
    )
    p = browser.new_page(viewport={"width": 960, "height": 540})
    p.on("pageerror", lambda e: print(e))
    p.on("console", lambda m: print(m.text[:300]) if m.type == "error" else None)
    p.goto("http://127.0.0.1:5173/postcards.html")
    p.wait_for_function("typeof window.captureArena==='function'")
    out = Path(os.getenv("CAPTURE", "previews"))
    out.mkdir(exist_ok=True)
    for i in range(8):
        p.evaluate("i=>window.captureArena(i)", i)
        p.wait_for_function("window.loaded")
        p.evaluate(
            "()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))"
        )
        p.screenshot(
            path=str(out / f"venue{i}.jpg"), type="jpeg", quality=92, timeout=60000
        )
        print("Rendered", i, flush=True)
    browser.close()
