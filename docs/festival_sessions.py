"""Two isolated browser sessions, normal HTTP + ticketed WebSockets, real match clock."""

import os
import uuid

from playwright.sync_api import sync_playwright

URL = os.getenv("GAME_URL", "http://127.0.0.1:8000")
CLIENT = """async ({name, password, root})=>{
window.api=async(route,obj)=>{
  let r=await fetch('/api/'+route,obj===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Game':'punju'},body:JSON.stringify(obj)})
  if(!r.ok) throw Error(await r.text())
  return r.json()
}
window.errors=[];window.s=null
window.tx=(type,value)=>sock.send(JSON.stringify({id:s.id,version:s.version,type,value}))
window.attach=async code=>{
 window.s=null
 let ticket=(await api('ws-ticket',{code})).ticket
 const ws=window.sock=new WebSocket((root||location.origin.replace('http','ws'))+'/ws/'+code,['punju','pf.'+ticket])
 ws.onmessage=e=>{
  const m=JSON.parse(e.data)
  if(m.type==='ping')ws.send(JSON.stringify({type:'pong',nonce:m.nonce}))
  else if(m.type==='error')errors.push(m.detail)
  else window.s=m
 }
}
await api('register',{name,password})
await api('buy',{item:'r0'})
await api('equip',{item:'r0'})
return (await api('me')).balance
}"""


def onboard(p):
    p.goto(URL + "/index.html")
    p.wait_for_selector(".auth")
    assert (
        p.evaluate(
            CLIENT,
            dict(
                name="cup" + uuid.uuid4().hex[:9],
                password=uuid.uuid4().hex,
                root=os.getenv("GAME_WS"),
            ),
        )
        == 95000
    )


if __name__ == "__main__":
    with sync_playwright() as w:
        browser = w.chromium.launch(
            executable_path=os.getenv("CHROMIUM"),
            args=[
                "--enable-unsafe-swiftshader",
                "--disable-background-timer-throttling",
            ],
        )
        a, b = [browser.new_context().new_page() for _ in range(2)]
        for p in (a, b):
            onboard(p)
        code = a.evaluate("async()=> (await api('rooms',{})).code")
        b.evaluate("code=>api('join',{code})", code)
        for p in (a, b):
            p.evaluate("code=>attach(code)", code)

        def both(expr, timeout=14000):
            for p in (a, b):
                p.wait_for_function("s && (" + expr + ")", timeout=timeout)

        def start(arena, stake):
            both("s.state==='ready' && s.people.every(p=>p.online)")
            a.evaluate("v=>tx('arena',v)", arena)
            both(f"s.arena==={arena} && !s.accepted")
            for p in (a, b):
                p.evaluate("tx('loaded',s.arena)")
            both("s.people.every(p=>p.loaded)")
            b.evaluate("tx('accept',s.arena)")
            both("s.accepted")
            for idx, p in enumerate((a, b)):
                p.evaluate("v=>tx('stake',v)", stake)
                both(f"s.people[{idx}].stake==={stake}")
            for p in (a, b):
                p.evaluate("tx('ready',true)")
            both(f"s.state==='countdown' && s.arena==={arena} && s.stake==={stake}")
            return a.evaluate("s.id")

        both("s.state==='ready' && s.people.every(p=>p.online)")
        a.evaluate("tx('stake',95001)")
        a.wait_for_function("errors.includes('Insufficient coins')")
        assert a.evaluate("errors.splice(0)") == ["Insufficient coins"]
        mid = start(1, 12345)
        both("s.people.every(p=>p.balance===82655)")
        both("s.state==='active'")
        b.evaluate("sock.close()")
        a.wait_for_function("s.pause>0")
        f = a.evaluate("s.frames")
        a.wait_for_timeout(500)
        assert a.evaluate("s.frames") == f
        b.evaluate("code=>attach(code)", code)
        both(f"!s.pause && s.frames>{f} && s.arena===1")
        print("PASS insufficient funds, custom stake, Konaseema, pause and reconnect")
        both(
            "s.state==='completed' && s.result.winner===null && s.people.every(p=>p.balance===95000)",
            80000,
        )
        for p in (a, b):
            p.evaluate("tx('rematch')")
        mid2 = start(6, 10000)
        assert mid != mid2
        both("s.state==='active' && s.arena===6")
        b.evaluate("tx('leave');tx('leave')")
        both("s.state==='completed' && s.result.winner===0")
        for p, amount in ((a, 105000), (b, 85000)):
            assert p.evaluate("errors") == []
            for _ in range(2):
                me = p.evaluate("api('me')")
                assert me["balance"] == amount
                assert [r["arena"] for r in me["history"]] == [6, 1]
                assert (
                    len([r for r in me["ledger"] if r["event"] == "settle:" + mid2])
                    == 1
                )
        print(
            "PASS timed draw, refund, Night Festival rematch, repeated forfeit, single settlement"
        )
        browser.close()
