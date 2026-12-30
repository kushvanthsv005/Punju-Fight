"""Exercise a running, disposable deployment through two isolated browsers."""

from playwright.sync_api import sync_playwright, expect
import os, uuid, json
from pathlib import Path

url = os.getenv("GAME_URL", "http://127.0.0.1:8000")
target = os.getenv("CAPTURE")


def capture(page, name):
    if target:
        Path(target).mkdir(exist_ok=True)
        page.screenshot(
            path=str(Path(target) / (name + ".jpg")),
            type="jpeg",
            quality=85,
            timeout=20000,
        )


def button(p, label):
    return p.get_by_role("button", name=label, exact=True)


def click(p, label):
    button(p, label).click()


def balance(p, value):
    expect(p.locator("header .money")).to_have_text(value)


def prepare(p, i):
    p.set_default_timeout(35000)
    p.on("pageerror", lambda msg: print("JS error", msg, flush=True))
    p.on(
        "console",
        lambda msg: (
            print("console", msg.text[:200], flush=True)
            if msg.type == "error"
            else None
        ),
    )
    p.goto(url)
    p.locator("input[name=name]").fill("tester" + uuid.uuid4().hex[:6])
    if i == 0:
        capture(p, "welcome")
    p.locator("input[name=password]").fill(uuid.uuid4().hex)
    click(p, "Create account")
    balance(p, "1,00,000")
    print("registered", i, flush=True)
    if i == 0:
        p.wait_for_timeout(1300)
        capture(p, "home")
    click(p, "Settings")
    click(p, "Low")
    click(p, "Shop")
    p.locator('[data-item="r' + str(i) + '"]').click()
    if i == 0:
        p.wait_for_timeout(750)
        capture(p, "shop")
    act = p.locator('[data-action="item"]')
    act.click()
    expect(act).to_have_text("Select")
    act.click()
    expect(act).to_have_text("Selected")
    click(p, "Gear")
    p.locator('[data-item="g0"]').click()
    act.click()
    expect(act).to_have_text("Equip")
    act.click()
    expect(act).to_have_text("Unequip")
    balance(p, "92,500" if i == 0 else "85,000")
    p.locator("nav [aria-label=Online]").click()
    print("purchased and equipped", i, flush=True)


expect.set_options(timeout=20000)
with sync_playwright() as w:
    browser = w.chromium.launch(
        executable_path=os.getenv("CHROMIUM"),
        args=["--enable-unsafe-swiftshader", "--disable-background-timer-throttling"],
    )
    a, b = [
        browser.new_context(viewport={"width": 960, "height": 620}).new_page()
        for _ in range(2)
    ]
    states = [{}, {}]

    def record(side, raw):
        msg = json.loads(raw)
        if msg.get("state") == "active":
            states[side][msg["frames"]] = msg["f"]

    for side, page in enumerate((a, b)):
        page.on(
            "websocket",
            lambda socket, side=side: socket.on(
                "framereceived", lambda raw: record(side, raw)
            ),
        )
    prepare(a, 0)
    prepare(b, 1)
    click(a, "Create room")
    code = a.get_by_test_id("code").inner_text()
    b.locator("input[name=code]").fill(code)
    click(b, "Join")
    expect(b.get_by_test_id("code")).to_have_text(code)
    for p in (a, b):
        expect(p.locator(".pair img")).to_have_count(2)
    a.wait_for_timeout(450)
    click(a, "Arena selection")
    a.locator('[data-venue="2"]').click()
    expect(a.locator('.panorama[data-arena="2"] canvas')).to_be_visible()
    a.wait_for_timeout(650)
    capture(a, "proposal")
    click(a, "Propose arena")
    expect(b.locator("[data-selected-arena]")).to_have_text("Royal Palace")
    click(b, "Accept arena")
    expect(a.locator(".consent")).to_contain_text("Arena accepted")
    a.get_by_label("Custom stake").fill("999999")
    expect(a.locator(".bid button")).to_be_disabled()
    a.get_by_label("Custom stake").fill("")
    click(a, "10,000")
    expect(b.locator(".pair .money").first).to_have_text("10,000")
    click(b, "10,000")
    for p in (a, b):
        expect(p.locator(".pair .money").last).to_have_text("10,000")
    for p in (a, b):
        expect(p.locator("[data-pool]")).to_have_text("20,000")
    capture(a, "room")
    for p in (a, b):
        p.locator(".room .primary").click()
    print("ready, locked", flush=True)
    expect(a.locator(".hud")).to_be_visible()
    expect(a.locator(".controls")).to_be_visible()
    expect(b.locator(".controls")).to_be_visible()
    for page in (a, b):
        expect(page.locator(".world")).to_have_attribute("data-arena", "2")
        expect(page.locator(".actions .act")).to_have_count(11)
        assert page.locator(".actions .act").evaluate_all(
            "els=>els.every((el,i)=>i===0||el.getBoundingClientRect().left>=els[i-1].getBoundingClientRect().right-1)"
        ), "ability controls overlap"
    print("active", flush=True)
    capture(a, "faceoff")
    b.keyboard.down("a")
    b.wait_for_timeout(340)
    b.keyboard.up("a")
    a.keyboard.down("d")
    # Begin with the three-hit action. Wait for real server hits before the signature.
    a.keyboard.down("u")
    expect(a.locator(".mine .streak")).to_be_visible(timeout=18000)
    a.keyboard.up("u")
    expect(a.locator(".act.a3")).to_have_attribute("aria-disabled", "false")
    a.keyboard.down("l")
    expect(a.locator(".act.a3 b")).to_be_visible(timeout=12000)
    a.keyboard.up("l")
    expect(a.locator(".act.a0")).to_have_attribute("aria-disabled", "false")
    a.keyboard.down("j")
    a.wait_for_timeout(450)
    capture(a, "battle")
    expect(a.locator(".victory h1")).to_have_text("Victory", timeout=50000)
    a.keyboard.up("j")
    a.keyboard.up("d")
    expect(b.locator(".victory h1")).to_have_text("Defeat")
    expect(a.locator(".results .gold")).to_contain_text("+10,000")
    expect(b.locator(".results .gold")).to_contain_text("-10,000")
    common = set(states[0]) & set(states[1])
    matched = [tick for tick in common if states[0][tick] == states[1][tick]]
    assert len(matched) > 40
    assert {"combo", "special"} <= {states[0][tick][0]["move"] for tick in matched}
    print(
        "victory and defeat", len(matched), "synchronized gameplay frames", flush=True
    )
    expect(a.locator(".totals")).to_contain_text("1,02,500")
    expect(b.locator(".totals")).to_contain_text("75,000")
    capture(a, "victory")
    click(a, "Rematch")
    click(b, "Rematch")
    for p in (a, b):
        expect(p.locator(".room")).to_be_visible()
        expect(p.locator("[data-pool]")).to_have_text("0")
    click(a, "Arena selection")
    a.locator('[data-venue="6"]').click()
    click(a, "Propose arena")
    expect(b.locator("[data-selected-arena]")).to_have_text("Night Festival")
    click(b, "Accept arena")
    expect(a.locator(".consent")).to_contain_text("Arena accepted")
    for p in (a, b):
        p.locator(".room .primary").click()
    for p in (a, b):
        expect(p.locator(".controls")).to_be_visible()
        expect(p.locator(".world")).to_have_attribute("data-arena", "6")
    capture(b, "night")
    b.locator(".quit").click()
    b.locator(".veil button").last.click()
    expect(a.locator(".victory h1")).to_have_text("Victory")
    expect(b.locator(".victory h1")).to_have_text("Defeat")
    print("PASS: Night Festival rematch shown on both screens")
    for p, amt, result in [(a, "1,02,500", "Win"), (b, "75,000", "Loss")]:
        click(p, "Return to lobby")
        balance(p, amt)
        click(p, "Profile")
        expect(p.locator(".leader b").first).to_have_text(result)
        expect(p.locator(".leader b").nth(1)).to_have_text(result)
    print(
        "PASS: two isolated sessions, purchases, real keyboard input, stake settlement, history",
        flush=True,
    )
    browser.close()
