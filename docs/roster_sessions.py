"""Exercise every signature and boost through two isolated, authenticated Chromium clients.

Run against a fresh, locally hosted game. Uses normal signup/buy/equip endpoints.
Uses the browser's WebSocket API so events can be compared even at low rendering FPS.
No test-only server endpoints or wallet edits.
"""

from playwright.sync_api import sync_playwright
import json, os, uuid
from pathlib import Path

url = os.getenv("GAME_URL", "http://127.0.0.1:8000")
specs = json.loads(
    (Path(__file__).resolve().parents[1] / "frontend/src/signatures.json").read_text(
        encoding="utf8"
    )
)
script = """() => {
window.api = async (route,data={})=>{
 const res=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json','X-Game':'punju'},body:JSON.stringify(data)})
 if(!res.ok)throw Error(route+' '+await res.text())
 return res.json()
}
window.attach=(code,side,mode,defense)=>{
 window.round=null;window.snapshots={};window.errors=[];let seq=0,ready=false
 window.sock=new WebSocket(location.origin.replace('http','ws')+'/ws/'+code)
 sock.onmessage=e=>{
 const s=JSON.parse(e.data)
 const tx=m=>sock.send(JSON.stringify(m))
 if(s.type==='ping'){tx({type:'pong',nonce:s.nonce});return}
 if(s.type==='error'){errors.push(s.detail);return}
 window.round=s
 if(s.state==='ready'&&s.people.every(p=>p.online)&&!s.people[side].ready&&!ready){
   if(!s.people[side].loaded){tx({type:'loaded',id:s.id,version:s.version,value:s.arena});return}
   if(!s.people.every(p=>p.loaded))return
   if(!s.accepted){if(side)tx({type:'accept',id:s.id,version:s.version,value:s.arena});return}
   ready=true;tx({type:'ready',id:s.id,version:s.version,value:true})
 }
 if(s.state==='completed'){snapshots[s.frames*13+12-s.f[0].slow]=s.f;return}
 if(s.state!=='active')return
 const t=s.frames
 snapshots[t*13+12-s.f[0].slow]=s.f
 // Chase, trade signatures, chain, boost, charge through hits and fire ultimates.
 let buttons=t<18?0:t<44?8:t<80?32:t<91?64:t<145?1:t<183?128:0
 // Trade a synchronized aerial clash, a normal hit into guard in each direction,
 // two evasions, and then uncancelled air attacks.
 if(defense)buttons=t<18?0:t<30?1024:t<45?0:t<61?(side?16:1):
    t<64?0:t<79?(side?1:16):t<84?0:t<95?4:t<113?0:t<124?(side?0:3):
    t<148?0:t<158?(side?3:0):t<177?0:t<186?256:t<201?0:t<213?512:0
 tx({type:'input',id:s.id,seq:++seq,x:side?-1:1,z:0,buttons,mode})
 }
}
}"""
with sync_playwright() as engine:
    browser = engine.chromium.launch(
        executable_path=os.getenv("CHROMIUM"),
        args=["--enable-unsafe-swiftshader", "--disable-background-timer-throttling"],
    )
    clients = [browser.new_context().new_page() for _ in range(2)]
    for p in clients:
        p.goto(url + "/index.html")
        p.wait_for_selector(".auth")
        p.evaluate(script)
    for pair in range(11):
        defense = pair == 10
        birds = ["r" + str((pair * 2 + i) % 20) for i in range(2)]
        for i, p in enumerate(clients):
            data = dict(
                name="pilot" + uuid.uuid4().hex[:8],
                password=uuid.uuid4().hex,
                item=birds[i],
            )
            p.evaluate(
                """async ({name,password,item})=>{
    await api('register',{name,password});await api('buy',{item});await api('equip',{item})
   }""",
                data,
            )
        code = clients[0].evaluate("async()=> (await api('rooms')).code")
        clients[1].evaluate("code=>api('join',{code})", code)
        for i, p in enumerate(clients):
            p.evaluate("args=>attach(...args)", [code, i, (pair * 2 + i) % 4, defense])
        for p in clients:
            p.wait_for_function(
                "round && (round.frames>=260||round.state==='completed')", timeout=35000
            )
        rows = [p.evaluate("()=>snapshots") for p in clients]
        errors = [p.evaluate("()=>errors") for p in clients]
        assert not any(errors), errors
        shared = set(rows[0]) & set(rows[1])
        assert len(shared) > 125, len(shared)
        assert all(rows[0][t] == rows[1][t] for t in shared), "player views diverged"
        for side, bird in enumerate(birds):
            spec = specs[bird]
            for row in rows:
                fs = [row[k][side] for k in sorted(row, key=int)]
                assert all(f["bird"] == bird for f in fs)
                kinds = {e["kind"] for f in fs for e in f["events"]}
                if defense:
                    assert {
                        "jump",
                        "clash",
                        "land",
                        "guard",
                        "blocked",
                        "dodge",
                        "aerial",
                        "leftHit",
                        "rightHit",
                    } <= kinds, (side, kinds)
                    for cd, peak in [(0, 19), (1, 30), (2, 32), (8, 42), (9, 51)]:
                        assert peak - 3 <= max(f["cd"][cd] for f in fs) <= peak
                        assert fs[-1]["cd"][cd] == 0
                    continue
                assert {
                    "special",
                    "signature",
                    "first",
                    "second",
                    "third",
                    "boost",
                    "ultimate",
                } <= kinds, (bird, kinds, fs[-1])
                if "finish" not in kinds:
                    # In a close trade the first ultimate can end the round while
                    # the other is still in windup. Its user cannot land after KO.
                    last = fs[-1]
                    assert (
                        last["hp"] == 0
                        and last["move"] == "ultimate"
                        and last["age"] < 15
                    )
                    assert any(
                        e["kind"] == "finish"
                        for e in row[max(row, key=int)][1 - side]["events"]
                    )
                assert any(
                    f["boost"]
                    == ["speed", "power", "shield", "stamina"][(pair * 2 + side) % 4]
                    for f in fs
                )
                for i, limit in [(3, spec["cd"]), (5, 81), (6, 300), (7, 360)]:
                    peak = max(f["cd"][i] for f in fs)
                    assert limit - 5 <= peak <= limit, (i, peak, limit)
                    assert any(
                        f["cd"][i] < peak - 10
                        for f in fs[fs.index(max(fs, key=lambda f: f["cd"][i])) + 1 :]
                    )
                assert any(f["slow"] > 0 for f in fs)
        print(
            "PASS",
            *(
                ["air, block and dodge"]
                if defense
                else [specs[b]["name"] for b in birds]
            ),
            len(shared),
            "matched frames",
            flush=True,
        )
        for p in clients:
            if p.evaluate("round.state") == "active":
                p.evaluate("sock.send(JSON.stringify({type:'leave',id:round.id}))")
            p.wait_for_function("round.state==='completed'")
            p.evaluate("async()=>{sock.close();await api('logout')}")
    browser.close()
