import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from backend import combat, db, rooms
from backend.main import app, limits


def register():
    return db.register("p" + uuid4().hex[:10], "unused")


@pytest.fixture(autouse=True)
def clean():
    rooms.rooms.clear()
    limits.clear()
    db.init()
    yield
    rooms.rooms.clear()


def test_cycle_missed_day_midnight_and_restart(monkeypatch):
    u = register()
    local = datetime(2027, 1, 11, 23, 59, 59, tzinfo=db.KOLKATA)
    monkeypatch.setattr(db, "now", lambda: int(local.timestamp()))
    for day in range(1, 8):
        assert db.profile(u)["daily"]["day"] == day
        assert db.claim(u) == day * 10000
        with pytest.raises(db.RuleError):
            db.claim(u)
        assert db.profile(u)["daily"]["badge"] == (day == 7)
        local += (
            timedelta(seconds=1) if day == 1 else timedelta(days=4 if day == 3 else 1)
        )
    db.init()
    p = db.profile(u)
    assert p["daily"]["day"] == 1 and p["daily"]["badge"] and p["daily"]["available"]
    assert p["balance"] == 380000
    assert len(p["ledger"]) == 8
    assert db.claim(u) == 10000
    assert db.profile(u)["balance"] == 390000


def test_claim_race():
    u = register()

    def worker(_):
        try:
            return db.claim(u)
        except db.RuleError:
            return 0

    with ThreadPoolExecutor(8) as pool:
        assert sum(pool.map(worker, range(16))) == 10000
    db.init()
    p = db.profile(u)
    assert len(p["ledger"]) == 2 and p["daily"]["claimed"] == 1
    assert p["balance"] == 110000 and not p["daily"]["available"]


def test_pool_and_idempotency():
    a, b = register(), register()
    m = db.new_id()
    db.lock(m, [a, b], 10000, 7)
    assert [db.balance(u) for u in [a, b]] == [90000, 90000]
    assert db.settle(m, a, "yield", [])
    assert not db.settle(m, b, "yield", []) and not db.settle(
        m, None, "restart", [], True
    )
    assert [db.balance(u) for u in [a, b]] == [110000, 90000]
    assert db.profile(a)["history"][0]["arena"] == 7
    assert db.profile(a)["history"][0]["pool"] == 20000
    for n in [-1, 1.2, True, False, "100", None, 2**31, 1000000000]:
        with pytest.raises(db.RuleError):
            db.lock(db.new_id(), [a, b], n)
    assert [db.balance(u) for u in [a, b]] == [110000, 90000]


def test_arena_and_custom_consent():
    a, b = register(), register()
    for uid in [a, b]:
        db.buy(uid, "r0")
        db.equip(uid, "r0")
    code = rooms.create(a)
    rooms.join(code, b)
    r = rooms.rooms[code]
    for p in r.people:
        p.queue = asyncio.Queue(6)

    def send(i, t, v):
        r.event(r.people[i], dict(id=r.ms, type=t, version=r.revision, value=v))

    for i, t, v in [
        (1, "arena", 4),
        (0, "arena", 8),
        (0, "accept", 0),
        (0, "ready", True),
        (0, "stake", 95001),
        (1, "stake", False),
    ]:
        with pytest.raises(db.RuleError):
            send(i, t, v)
    for n in [-1, 7, 3]:
        send(0, "arena", n)
        assert (
            not r.accepted and 0 <= r.arena < 8 and not any(p.loaded for p in r.people)
        )
        send(1, "loaded", r.arena)
        send(1, "accept", r.arena)
        with pytest.raises(db.RuleError):
            send(0, "ready", True)
        send(0, "loaded", r.arena)
    for i in (0, 1):
        send(i, "stake", 12345)
    for i in (0, 1):
        send(i, "ready", True)
    assert r.state == "countdown" and db.balance(a) == 82655
    with pytest.raises(db.RuleError):
        send(0, "arena", 1)
    r.finish(None, "cancelled", True)
    assert db.balance(b) == 95000


@pytest.mark.parametrize(
    "mask,move,wind,cost,cd", [(256, "left", 7, 18, 42), (512, "right", 10, 22, 51)]
)
def test_leg_moves(mask, move, wind, cost, cd):
    for defend in [0, 16, 4, 2]:
        a, b = [combat.fighter({"bird": "r0"}, i) for i in (0, 1)]
        a["x"], b["x"] = -1.16, 1.16
        step = lambda x, y: combat.step([a, b], [(0, 0, x), (0, 0, y)])
        a["sp"] = cost - 1
        step(mask, 0)
        assert a["move"] == "idle"
        a["sp"] = 100
        step(mask, 0)
        assert (
            a["move"] == move
            and a["sp"] == 100 - cost
            and a["cd"][8 + (mask == 512)] == cd
        )
        for _ in range(wind - 1):
            step(mask, defend)
        assert b["hp"] == 100
        step(mask, defend)
        if defend in (4, 2):
            assert b["hp"] == 100
        elif defend:
            assert 95 <= b["hp"] < 100
        else:
            assert b["hp"] < 90 and b["knock"] > 0
        for _ in range(cd - wind - 1):
            step(mask, 0)
        assert a["hits"] <= 1 and a["move"] == "idle"
        step(mask, 0)
        assert a["move"] == move


def test_one_time_room_ticket():
    with TestClient(app) as c:

        def post(route, **fields):
            return c.post(
                "/api/" + route,
                json=fields,
                headers={"x-game": "punju", "origin": "http://testserver"},
            )

        post("register", name="p" + uuid4().hex[:8], password="testing only")
        post("buy", item="r0")
        post("equip", item="r0")
        code = post("rooms").json()["code"]
        assert post("ws-ticket", code="UNKNOWN1").status_code == 409
        ticket = post("ws-ticket", code=code).json()["ticket"]
        c.cookies.clear()

        def join():
            return c.websocket_connect(
                "/ws/" + code,
                subprotocols=["punju", "pf." + ticket],
                headers={"origin": "http://testserver"},
            )

        with join() as ws:
            assert ws.accepted_subprotocol == "punju"
            m = ws.receive_json()
            if m["type"] == "ping":
                m = ws.receive_json()
            assert m["code"] == code
        with pytest.raises(WebSocketDisconnect):
            with join():
                pass


def test_daily_two_sessions_and_origin():
    with TestClient(app) as client:
        credentials = {"name": "d" + uuid4().hex[:10], "password": uuid4().hex}
        headers = {"x-game": "punju", "origin": "http://testserver"}
        assert (
            client.post("/api/register", json=credentials, headers=headers).status_code
            == 200
        )
        first = client.cookies["session"]
        assert (
            client.post("/api/login", json=credentials, headers=headers).status_code
            == 200
        )
        second = client.cookies["session"]
        assert first != second
        assert (
            client.post(
                "/api/daily",
                json={},
                headers={**headers, "origin": "https://wrong.example"},
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/api/daily", json={"day": 7, "amount": 70000}, headers=headers
            ).json()["amount"]
            == 10000
        )
        client.cookies.clear()
        client.cookies.set("session", first)
        assert client.post("/api/daily", json={}, headers=headers).status_code == 409
        profile = client.get("/api/me").json()
        assert profile["balance"] == 110000 and not profile["daily"]["available"]
        assert sum(e["amount"] for e in profile["ledger"]) == 110000


def test_stale_arena_loading_does_not_override_new_proposal():
    a, b = register(), register()
    for u in (a, b):
        db.buy(u, "r0")
        db.equip(u, "r0")
    code = rooms.create(a)
    rooms.join(code, b)
    r = rooms.rooms[code]
    for p in r.people:
        p.queue = asyncio.Queue(6)
    old = r.revision
    r.event(r.people[0], dict(type="arena", id=r.ms, version=old, value=6))
    r.event(r.people[1], dict(type="loaded", id=r.ms, version=old, value=0))
    assert not r.people[1].loaded and r.arena == 6
    with pytest.raises(db.RuleError):
        r.event(r.people[1], dict(type="accept", id=r.ms, version=old, value=0))
    assert not r.accepted
