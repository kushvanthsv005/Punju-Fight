"""Set TEST_DB only to a disposable, empty PostgreSQL database."""

import uuid
import time
import asyncio
from concurrent.futures import ThreadPoolExecutor
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from backend.main import app, limits
from backend import db, rooms, combat

HEADER = {"origin": "http://testserver", "x-game": "punju"}


def name():
    return "u" + uuid.uuid4().hex[:9]


def account():
    uid = db.register(name(), "unused")
    db.buy(uid, "r0")
    db.equip(uid, "r0")
    return uid


@pytest.fixture(autouse=True)
def reset():
    rooms.rooms.clear()
    limits.clear()
    db.init()
    yield
    rooms.rooms.clear()


def post(client, path, data):
    return client.post("/api/" + path, json=data, headers=HEADER)


def test_bonus_auth_logout():
    with TestClient(app) as c:
        cred = dict(name=name(), password="test-only-password")
        assert post(c, "register", cred).json()["balance"] == 100000
        cookie = c.cookies["session"]
        assert (
            post(c, "register", {**cred, "name": cred["name"].upper()}).status_code
            == 409
        )
        assert c.post("/api/buy", json=dict(item="r0")).status_code == 403
        post(c, "logout", {})
        assert (
            c.get("/api/me", headers={"cookie": "session=" + cookie}).status_code == 401
        )
        assert post(c, "login", {**cred, "password": "incorrect"}).status_code == 401
        assert post(c, "login", cred).json()["balance"] == 100000
        assert post(c, "equip", {"item": "r4"}).status_code == 409
        assert post(c, "buy", {"item": "r4"}).json()["balance"] == 89500
        assert post(c, "equip", {"item": "r4"}).json()["loadout"] == {"bird": "r4"}


def test_concurrent_purchases_and_overdraft():
    u = account()
    with ThreadPoolExecutor(6) as pool:
        assert sum(pool.map(lambda _: db.buy(u, "r14"), range(12))) == 1
    assert db.profile(u)["balance"] == 45000
    db.buy(u, "r9")
    with pytest.raises(db.RuleError):
        db.buy(u, "r17")
    assert db.profile(u)["balance"] == 2500
    assert "r17" not in db.profile(u)["owned"]


def test_room_and_double_settlement():
    a, b, c = account(), account(), account()
    code = rooms.create(a)
    assert rooms.join(code, a) == code
    rooms.join(code, b)
    with pytest.raises(db.RuleError):
        rooms.join(code, c)
    with pytest.raises(db.RuleError):
        rooms.create(a)
    m = db.new_id()
    db.lock(m, [a, b], 1000)
    with ThreadPoolExecutor(4) as pool:
        assert sum(pool.map(lambda _: db.settle(m, b, "yield", []), range(8))) == 1
    assert db.profile(a)["balance"] == 94000 and db.profile(b)["balance"] == 96000
    assert db.profile(b)["wins"] == 1
    assert db.profile(a)["losses"] == 1


def test_atomic_failed_stake_and_restart():
    a, b = account(), account()
    db.buy(b, "r14")
    db.buy(b, "r9")
    with pytest.raises(db.RuleError):
        db.lock(db.new_id(), [a, b], 5000)
    assert db.profile(a)["balance"] == 95000
    m = db.new_id()
    db.lock(m, [a, b], 500)
    db.init()
    db.init()
    assert db.profile(a)["balance"] == 95000 and db.profile(b)["balance"] == 2500
    assert db.profile(a)["history"][0]["result"] == "Void"
    assert not db.settle(m, a, "yield", [])


def load_arena(r):
    for seat in r.people:
        r.event(seat, dict(type="loaded", id=r.ms, version=r.revision, value=r.arena))
    r.event(
        r.people[1], dict(type="accept", id=r.ms, version=r.revision, value=r.arena)
    )


def pair():
    a, b = account(), account()
    code = rooms.create(a)
    rooms.join(code, b)
    r = rooms.rooms[code]
    for p in r.people:
        p.queue = asyncio.Queue(6)
    for p in r.people:
        r.event(p, dict(id=r.ms, type="stake", version=r.revision, value=500))
    load_arena(r)
    for p in r.people:
        r.event(p, dict(id=r.ms, type="ready", version=r.revision, value=True))
    assert r.state == "countdown"
    return r, a, b


def test_cancel_refunds_and_draw():
    r, a, b = pair()
    r.event(r.people[0], dict(type="leave", id=r.ms))
    assert (
        r.state == "cancelled"
        and db.profile(a)["balance"] == 95000
        and db.profile(b)["balance"] == 95000
    )
    r, a, b = pair()
    r.state = "active"
    r.ticks = rooms.round_ticks - 1
    r.tick()
    assert r.result == {"winner": None, "reason": "time"}
    assert db.profile(a)["balance"] == 95000 and db.profile(b)["draws"] == 1
    old = r.ms
    for p in r.people:
        r.event(p, dict(id=old, type="rematch"))
    assert (
        r.state == "ready"
        and r.ms != old
        and all(not p.ready and not p.stake for p in r.people)
    )
    with pytest.raises(db.RuleError):
        r.event(r.people[0], dict(id=old, type="leave"))


def test_timeout_and_disconnect_pause():
    r, a, b = pair()
    r.state = "active"
    p = r.people[0]
    p.disconnect()
    r.tick()
    assert r.ticks == -150
    p.missing -= 30
    r.tick()
    assert db.profile(b)["balance"] == 95500 and db.profile(a)["losses"] == 1
    r, a, b = pair()
    r.state = "active"
    for p in r.people:
        p.disconnect()
        p.missing -= 30
    r.tick()
    assert r.state == "cancelled" and db.profile(a)["balance"] == 95000


def test_input_replay_validation_and_yield():
    r, a, b = pair()
    r.state = "active"
    r.ticks = 0
    event = dict(type="input", id=r.ms, x=1, z=0, buttons=1, seq=1)
    p = r.people[0]
    for patch in [
        dict(x=2),
        dict(z=float("nan")),
        dict(buttons=2048),
        dict(mode=4),
        dict(mode=True),
        dict(type="win"),
        dict(seq=False),
    ]:
        with pytest.raises(db.RuleError):
            r.event(p, {**event, **patch})
    r.event(p, event)
    with pytest.raises(db.RuleError):
        r.event(p, event)
    for i in range(2, 400):
        r.event(p, {**event, "seq": i})
        r.tick()
        if r.result:
            break
    assert r.result == {"winner": 0, "reason": "yield"}
    assert db.profile(a)["balance"] == 95500
    assert r.fighters[1]["hp"] == 0
    assert r.fighters[0]["hits"] > 5


def test_rules_block_dodge_jump_and_cooldown():
    for key, damage in [(0, 11), (16, 2), (4, 0), (2, 0)]:
        fighters = [combat.fighter({"bird": "r0"}, i) for i in (0, 1)]
        a, b = fighters
        a["x"] = -1
        b["x"] = 1
        for _ in range(7):
            combat.step(fighters, [(0, 0, 1), (0, 0, key)])
        assert abs(a["damage"] - damage) <= 1 and a["cd"][0] > 0


def read(ws, check=lambda s: True):
    for _ in range(90):
        m = ws.receive_json()
        if m["type"] == "ping":
            ws.send_json(dict(type="pong", nonce=m["nonce"]))
            continue
        if m["type"] == "state" and check(m):
            return m
    raise AssertionError("Timed out waiting for state")


def test_websocket_sync_reconnect_and_privacy(monkeypatch):
    with TestClient(app) as c:

        def register():
            post(c, "register", dict(name=name(), password="test-password"))
            post(c, "buy", {"item": "r0"})
            post(c, "equip", {"item": "r0"})
            return {**HEADER, "cookie": "session=" + c.cookies["session"]}

        a = register()
        code = post(c, "rooms", {}).json()["code"]
        b = register()
        assert post(c, "join", dict(code=code)).status_code == 200
        stranger = register()
        path = "/ws/" + code
        with pytest.raises(WebSocketDisconnect):
            with c.websocket_connect(path, headers=stranger):
                pass
        with pytest.raises(WebSocketDisconnect):
            with c.websocket_connect(
                path, headers={**a, "origin": "http://invalid.test"}
            ):
                pass
        with c.websocket_connect(path, headers=a) as wa:
            with c.websocket_connect(path, headers=b) as wb:
                s = read(wa, lambda s: all(p["online"] for p in s["people"]))
                assert "uid" not in s["people"][0]
                for w in (wa, wb):
                    w.send_json(
                        dict(id=s["id"], version=s["version"], type="loaded", value=0)
                    )
                read(wb, lambda s: all(p["loaded"] for p in s["people"]))
                wb.send_json(
                    dict(id=s["id"], version=s["version"], type="accept", value=0)
                )
                s = read(wa, lambda s: s["accepted"])
                vote = dict(id=s["id"], type="ready", version=s["version"], value=True)
                wa.send_json(vote)
                read(wb, lambda s: s["people"][0]["ready"])
                wb.send_json(vote)
                read(wa, lambda s: s["state"] == "countdown")
                rooms.rooms[code].ticks = -2
                read(wa, lambda s: s["state"] == "active")
                wa.send_json(dict(type="input", id=s["id"], seq=1, x=1, z=0, buttons=0))
                read(wb, lambda s: s["f"][0]["x"] > -2.35)
            stopped = read(wa, lambda s: s["pause"] > 0)
            assert stopped["frames"] == read(wa, lambda s: s["pause"] > 0)["frames"]
            with c.websocket_connect(path, headers=b) as wb2:
                resumed = read(wb2, lambda s: not s["pause"])
                assert resumed["id"] == s["id"]
                wb2.send_json(dict(type="leave", id=s["id"]))
                end = read(wa, lambda s: s["state"] == "completed")
                assert end["result"] == dict(winner=0, reason="forfeit")


def test_equal_stakes_stale_consent_and_lock():
    a, b = account(), account()
    code = rooms.create(a)
    rooms.join(code, b)
    r = rooms.rooms[code]
    p, q = r.people
    p.queue = asyncio.Queue(5)
    q.queue = asyncio.Queue(5)

    def send(peer, event, value, revision=None):
        r.event(
            peer,
            dict(
                id=r.ms,
                type=event,
                value=value,
                version=r.revision if revision is None else revision,
            ),
        )

    send(p, "stake", 500)
    with pytest.raises(db.RuleError):
        send(q, "ready", True)
    assert db.profile(a)["balance"] == 95000
    send(q, "stake", 500)
    load_arena(r)
    original = r.revision
    send(p, "ready", True)
    send(p, "ready", False)
    with pytest.raises(db.RuleError):
        send(p, "ready", True, original)
    send(p, "ready", True)
    send(q, "stake", 1000)
    assert not p.ready
    send(p, "stake", 1000)
    send(q, "ready", True)
    assert r.state == "ready" and db.profile(a)["balance"] == 95000
    send(p, "ready", True)
    assert r.state == "countdown" and db.profile(a)["balance"] == 94000
    with pytest.raises(db.RuleError):
        send(q, "stake", 0)
    r.finish(None, "cancelled", True)
    assert db.profile(a)["balance"] == 95000 and db.profile(b)["balance"] == 95000


def test_seed_data_and_equipment():
    birds = [item for item in db.items.values() if item["slot"] == "bird"]
    assert len(birds) == 20
    assert len({tuple(item["shape"]) for item in birds}) == 20
    assert len({tuple(item["colors"]) for item in birds}) == 20
    assert all(
        sum(item["stats"]) == 300 and 5000 <= item["price"] <= 50000 for item in birds
    )
    u = account()
    before = combat.fighter(db.profile(u)["loadout"], 0)
    for item in ("g0", "g3", "g6"):
        db.buy(u, item)
        db.equip(u, item)
    kit = db.profile(u)["loadout"]
    assert set(kit) == {"blade", "guard", "skin", "bird"} and before == combat.fighter(
        kit, 0
    )
    assert "blade" not in db.equip(u, "g0")
