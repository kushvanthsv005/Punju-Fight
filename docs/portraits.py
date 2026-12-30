"""Optional build-time portrait export. Run with Vite on port 5173 from frontend/."""

import base64
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROMIUM"), args=["--enable-unsafe-swiftshader"]
    )
    page = browser.new_page()
    page.on("pageerror", lambda e: print(str(e)))
    page.goto("http://localhost:5173/portraits.html")
    page.wait_for_function("window.paint !== undefined")
    for i in range(20):
        b = page.evaluate("i=>window.paint(i)", i)
        Path(f"public/r{i}.webp").write_bytes(base64.b64decode(b.split(",")[1]))
    browser.close()
