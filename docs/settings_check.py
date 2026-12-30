"""Verify standalone settings, power feedback and custom controls in a real round."""

import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

file = Path(__file__).resolve().parents[1] / "frontend/Punju-Fight-Solo.html"
with sync_playwright() as w:
    browser = w.chromium.launch(
        executable_path=os.getenv("CHROMIUM"), args=["--enable-unsafe-swiftshader"]
    )
    p = browser.new_context(
        offline=True, viewport={"width": 920, "height": 600}
    ).new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))

    def click(text):
        p.get_by_role("button", name=text, exact=True).click()

    p.goto(file.as_uri())
    click("Graphics · High")
    p.locator(".tune summary").click()
    for label in ("Reduce flashes", "Reduce motion", "High contrast"):
        p.get_by_label(label, exact=True).check()
    p.get_by_label("Impact intensity").press("Home")
    click("Combo U")
    p.keyboard.press("q")
    p.reload()
    p.locator(".tune summary").click()
    expect(p.get_by_label("Impact intensity")).to_have_value("0")
    for label in ("Reduce flashes", "Reduce motion", "High contrast"):
        expect(p.get_by_label(label, exact=True)).to_be_checked()
    expect(p.get_by_role("button", name="Combo Q", exact=True)).to_be_visible()
    p.locator(".tune summary").click()
    click("Easy")
    click("Start practice")
    expect(p.locator(".actions")).to_be_visible(timeout=40000)
    p.keyboard.press("v")
    expect(p.locator(".selector")).to_contain_text("Power")
    p.keyboard.press("o")
    expect(p.get_by_role("status")).to_contain_text("Build power", timeout=6000)
    p.keyboard.down("q")
    expect(p.locator(".act.a5.cooling")).to_be_visible(timeout=10000)
    p.keyboard.up("q")
    assert not errors, errors
    print(
        "PASS: persisted remap and effects settings, selector, unavailable ultimate and remapped combo"
    )
    browser.close()
