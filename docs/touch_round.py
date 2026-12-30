"""Touch UI versus an authenticated sparring partner in a separate browser context."""

import os

from festival_sessions import onboard
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as w:
    browser = w.chromium.launch(
        executable_path=os.getenv("CHROMIUM"),
        args=["--enable-unsafe-swiftshader", "--disable-background-timer-throttling"],
    )
    a = browser.new_context(
        has_touch=True, is_mobile=True, viewport={"width": 844, "height": 390}
    ).new_page()
    b = browser.new_context().new_page()
    expect.set_options(timeout=22000)
    errors = []
    a.on("pageerror", lambda e: errors.append(str(e)))
    for p in [a, b]:
        onboard(p)
    a.evaluate(
        "localStorage.setItem('pf-options',JSON.stringify({quality:'Low',touch:true}))"
    )
    a.reload()
    a.locator(".rewardLink").tap()
    expect(a.locator(".giftbox")).to_have_count(7)
    expect(a.locator(".future")).to_have_count(6)
    if os.getenv("CAPTURE"):
        a.screenshot(path=os.environ["CAPTURE"] + "/gifts.jpg")
    a.get_by_role("button", name="Claim", exact=True).tap()
    expect(a.locator(".rewardFlash")).to_contain_text("10,000")
    expect(a.locator(".rewardNote")).to_contain_text("Next gift")
    a.reload()
    me = a.evaluate("fetch('/api/me').then(r=>r.json())")
    assert me["balance"] == 105000 and not me["daily"]["available"]
    print("PASS daily claim, next gift countdown and reload")
    a.locator("nav [aria-label=Online]").tap()
    a.get_by_role("button", name="Create room", exact=True).tap()
    code = a.get_by_test_id("code").inner_text()
    b.evaluate("async code=>{await api('join',{code});await attach(code)}", code)
    b.wait_for_function("s && s.people[0].loaded && s.people[0].online")
    b.evaluate("tx('loaded',s.arena);tx('accept',s.arena)")
    b.wait_for_function("s.accepted")
    b.evaluate("""()=>{
    window.handled=new Set();window.keys=new Set();window.stage='move'
    let seq=0
    sock.addEventListener('message',e=>{
     let r=JSON.parse(e.data)
     if(r.state!=='active'&&r.state!=='completed')return
     let [p,q]=r.f
     handled.add(p.move)
     for(let ev of p.events)keys.add(ev.kind)
     let buttons=stage==='trade'&&p.meter<42?1:stage==='guard'?16:0
     let dx=p.x-q.x,dz=p.z-q.z,len=Math.max(0.1,Math.hypot(dx,dz))
     if(r.state==='active')sock.send(JSON.stringify({type:'input',id:r.id,seq:++seq,x:dx/len,z:dz/len,buttons}))
    })
    tx('ready',true)
    }""")
    a.locator(".room .primary").tap()
    expect(a.locator(".joystick")).to_be_visible()
    cdp = a.context.new_cdp_session(a)

    def hold(selector, ms, offset=0):
        box = a.locator(selector).bounding_box()
        pt = {
            "x": box["x"] + box["width"] / 2 + offset,
            "y": box["y"] + box["height"] / 2,
        }
        cdp.send(
            "Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [pt]}
        )
        a.wait_for_timeout(ms)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

    def act(i, kind):
        try:
            a.locator(f".act.a{i}[aria-disabled=false]").tap(timeout=10000)
            b.wait_for_function('keys.has("' + kind + '")', timeout=4500)
            print("PASS tap", kind)
        except Exception:
            print(
                "state",
                b.evaluate(
                    "()=>[s.frames,s.f[0].hp,s.f[0].sp,s.f[0].meter,s.f[1].hp,[...handled],[...keys]]"
                ),
            )
            raise

    hold(".joystick", 300, 26)
    b.wait_for_function("handled.has('run')")
    act(1, "jump")
    act(2, "dodge")
    expect(a.locator(".act.a4")).to_have_attribute("aria-disabled", "false")
    b.evaluate("window.stage='trade'")
    hold(".act.a4", 850)
    b.wait_for_function("handled.has('block') && s.f[0].meter>=42")
    b.evaluate("window.stage='guard'")
    b.wait_for_function("s.f[1].move==='block'")
    act(0, "blocked")
    b.evaluate("window.stage='move'")
    act(6, "boost")
    act(8, "leftHit")
    act(9, "rightHit")
    act(10, "aerial")
    act(5, "third")
    act(3, "signature")
    act(7, "finish")
    expect(a.locator(".victory h1")).to_have_text("Victory")
    assert not errors and not b.evaluate("errors"), errors
    print("PASS free match, mobile controls, all hits and victory")
    browser.close()
