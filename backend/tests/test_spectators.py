import asyncio
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from backend import db, combat, rooms, tournaments, spectators
from backend.main import app, limits, watch_tickets

H = {"origin": "http://testserver", "x-game": "punju"}


@pytest.fixture(autouse=True)
def reset():
    db.init()
    rooms.rooms.clear()
    tournaments.active.clear()
    spectators.watching.clear()
    watch_tickets.clear()
    limits.clear()
    yield
    rooms.rooms.clear()
    tournaments.active.clear()
    spectators.watching.clear()
    watch_tickets.clear()


def uid():
    u = db.register("s" + uuid4().hex[:10], "unused")
    db.buy(u, "r0")
    db.equip(u, "r0")
    return u


def pair():
    a, b = uid(), uid()
    code = rooms.create(a)
    rooms.join(code, b)
    return rooms.rooms[code], a, b


def test_spectator_access_and_public_view():
    r, a, b = pair()
    viewer = uid()
    assert not spectators.allowed(r, a)
    assert not spectators.allowed(None, viewer)
    assert spectators.allowed(r, viewer)
    assert rooms.current(viewer) is None and len(r.people) == 2
    p = spectators.snapshot(r)
    assert p["type"] == "watch-state"
    assert set(p) == {"type", "code", "id", "mode", "state", "arena", "frames", "paused", "people", "f", "result"}
    assert all(set(x) == {"name", "kit"} and x["kit"] == {} for x in p["people"])
    r.fighters = [combat.fighter(q.kit, i) for i,q in enumerate(r.people)]
    r.fighters[0]["secret"] = "must not leak"
    r.fighters[0]["events"] = [{"id":1,"kind":"strike","life":9,"value":3,"private":"secret"}]
    r.state = "active"
    p = spectators.snapshot(r)
    assert len(p["f"]) == 2 and p["f"][0]["hp"] == 100
    assert "secret" not in p["f"][0] and "private" not in p["f"][0]["events"][0]
    assert p["people"][0]["kit"]["bird"] == "r0"
    assert spectators.reserve(r, viewer)
    assert not spectators.reserve(r, viewer)
    spectators.release(r.code, viewer)
    assert spectators.reserve(r, viewer)
    spectators.release(r.code, viewer)
    # A viewer cannot spectate while assigned to a live room.
    rooms.create(viewer)
    assert not spectators.allowed(r, viewer)


def test_tournament_separate_watch_access():
    u = [uid() for _ in range(3)]
    code = tournaments.create(u[0])["code"]
    for x in u[1:]:
        tournaments.join(code,x)
    t = tournaments.active[code]
    t.begin(u[0])
    match = next(m for m in t.rounds[0] if m["status"] == "playing")
    bye = next(m["winner"] for m in t.rounds[0] if m["status"] == "bye")
    r = rooms.rooms[match["code"]]
    assert spectators.allowed(r, bye)
    assert not spectators.allowed(r, match["a"])
    assert not spectators.allowed(r, uid())
    assert any(m["watchCode"] == r.code for m in t.view(bye)["rounds"][0])
    assert all(m["watchCode"] is None for m in t.view(match["a"])["rounds"][0])
    r.fighters = [combat.fighter(p.kit,i) for i,p in enumerate(r.people)]
    db.lock(r.ms,[p.uid for p in r.people],0,r.arena,"tournament")
    r.state = "active"
    r.finish(0,"yield")
    assert rooms.current(bye) and not spectators.allowed(r, bye)


def test_watch_limit():
    r, a, b = pair()
    viewers = [uid() for _ in range(spectators.MAX_VIEWERS + 1)]
    assert all(spectators.reserve(r,u) for u in viewers[:-1])
    assert not spectators.reserve(r,viewers[-1])
    spectators.release(r.code,viewers[0])
    assert spectators.reserve(r,viewers[-1])


def test_socket_ticket_origin_role_readonly_and_reconnect():
    with TestClient(app) as client:
        sessions=[]
        for _ in range(3):
            response=client.post("/api/register",headers=H,json={"name":"s"+uuid4().hex[:10],"password":"test-only-password"})
            assert response.status_code==200
            assert client.post("/api/buy",headers=H,json={"item":"r0"}).status_code==200
            assert client.post("/api/equip",headers=H,json={"item":"r0"}).status_code==200
            sessions.append(client.cookies["session"])
        def select(index):
            client.cookies.clear()
            client.cookies.set("session",sessions[index])
        select(0)
        code=client.post("/api/rooms",headers=H,json={}).json()["code"]
        assert client.post("/api/watch-ticket",headers=H,json={"code":code}).status_code==409
        player_ticket=client.post("/api/ws-ticket",headers=H,json={"code":code}).json()["ticket"]
        select(1)
        assert client.post("/api/join",headers=H,json={"code":code}).status_code==200
        select(2)
        r=rooms.rooms[code]
        stakes=[p.stake for p in r.people]
        before=[(p.ready,p.queue,p.seq,p.control,p.tap,p.seen) for p in r.people]
        assert client.post("/api/watch-ticket",headers={**H,"origin":"https://wrong.example"},json={"code":code}).status_code==403
        assert client.post("/api/watch-ticket",headers=H,json={"code":"UNKNOWN1"}).status_code==409
        assert client.post("/api/ws-ticket",headers=H,json={"code":code}).status_code==409
        def ticket(): return client.post("/api/watch-ticket",headers=H,json={"code":code}).json()["ticket"]
        def connect(token,origin="http://testserver",code_=code):
            return client.websocket_connect("/ws/watch/"+code_,subprotocols=["punju-watch","watch."+token],headers={"origin":origin})
        with pytest.raises(WebSocketDisconnect):
            with connect(player_ticket): pass
        wrong=ticket()
        with pytest.raises(WebSocketDisconnect):
            with connect(wrong,"https://wrong.example"): pass
        token=ticket()
        with connect(token) as ws:
            assert ws.accepted_subprotocol=="punju-watch"
            snapshot=ws.receive_json()
            assert snapshot["type"]=="watch-state" and len(snapshot["people"])==2
            assert "stake" not in snapshot and "balance" not in snapshot["people"][0]
            assert spectators.watching and len(r.people)==2
            ws.send_json({"type":"stake","id":r.ms,"version":r.revision,"value":99999})
            with pytest.raises(WebSocketDisconnect) as e:
                for _ in range(25):
                    ws.receive_json()
            assert e.value.code==1008
        assert [p.stake for p in r.people]==stakes
        assert [(p.ready,p.queue,p.seq,p.control,p.tap,p.seen) for p in r.people]==before
        assert not spectators.watching
        with pytest.raises(WebSocketDisconnect):
            with connect(token): pass
        # Fresh single-use ticket reconnects without adding a third player.
        token=ticket()
        with connect(token) as ws:
            assert ws.receive_json()["code"]==code
        assert len(r.people)==2
        client.cookies.clear()
        assert client.post("/api/watch-ticket",headers=H,json={"code":code}).status_code==401


def test_live_combat_is_unchanged_and_revoked_session_stops_watch():
    with TestClient(app) as client:
        r,a,b=pair()
        for p in r.people:
            p.queue=asyncio.Queue(6)
            p.seen=rooms.clock()
        r.fighters=[combat.fighter(p.kit,i) for i,p in enumerate(r.people)]
        db.lock(r.ms,[p.uid for p in r.people],0,r.arena,"friendly")
        r.state="active"
        assert client.post("/api/register",headers=H,json={"name":"s"+uuid4().hex[:10],"password":"test-only-password"}).status_code==200
        def connect():
            token=client.post("/api/watch-ticket",headers=H,json={"code":r.code}).json()["ticket"]
            return client.websocket_connect("/ws/watch/"+r.code,subprotocols=["punju-watch","watch."+token],headers={"origin":"http://testserver"})
        with connect() as ws:
            s=ws.receive_json()
            assert len(s["f"])==2 and s["state"]=="active"
            ws.send_json({"type":"input","id":r.ms,"x":1,"z":0,"buttons":2047,"seq":99})
            with pytest.raises(WebSocketDisconnect):
                for _ in range(25): ws.receive_json()
        assert all(p.seq==-1 and p.control==(0,0,0) for p in r.people)
        assert [f["hp"] for f in r.fighters]==[100,100]
        assert not r.result and len(r.people)==2
        with connect() as ws:
            assert ws.receive_json()["f"][0]["hp"]==100
            assert client.post("/api/logout",headers=H,json={}).status_code==200
            with pytest.raises(WebSocketDisconnect) as e:
                for _ in range(50): ws.receive_json()
            assert e.value.code==1008
        r.finish(1,"yield")
        assert r.result=={"winner":1,"reason":"yield"}
        assert db.profile(b)["wins"]==1 and db.profile(a)["losses"]==1
