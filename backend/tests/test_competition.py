import asyncio
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient
from backend import db, rooms, tournaments
from backend.main import app, limits

@pytest.fixture(autouse=True)
def reset():
    rooms.rooms.clear()
    tournaments.active.clear()
    limits.clear()
    db.init()
    yield
    rooms.rooms.clear()
    tournaments.active.clear()

def user():
    uid = db.register("r" + uuid4().hex[:10], "unused")
    db.buy(uid, "r0")
    db.equip(uid, "r0")
    return uid

def ready(r):
    for p in r.people:
        p.queue = asyncio.Queue(6)
    def send(i, t, v):
        r.event(r.people[i], dict(type=t, id=r.ms, version=r.revision, value=v))
    for i in (0,1):
        send(i, "loaded", r.arena)
    if not r.accepted:
        send(1, "accept", r.arena)
    with pytest.raises(db.RuleError):
        send(0, "stake", 1)
    for i in (0,1):
        send(i, "ready", True)
    assert r.state == "countdown"
    r.state = "active"

def test_ranked_rating_is_server_only_and_idempotent():
    a,b = user(),user()
    code = rooms.create(a, "ranked")
    rooms.join(code,b)
    r=rooms.rooms[code]
    ready(r)
    r.finish(0,"yield")
    assert db.profile(a)["rating"] == 1016
    assert db.profile(b)["rating"] == 984
    assert r.people[0].rating_delta == 16
    assert r.people[1].rating_delta == -16
    assert db.profile(a)["ranked_wins"] == 1
    assert db.profile(a)["history"][0]["mode"] == "ranked"
    assert not db.settle(r.ms,b,"yield",[])
    assert db.profile(a)["rating"] == 1016
    leaders=db.ranked_leaders()
    assert any(x["name"] == db.profile(a)["name"] and x["tier"]=="Bronze" for x in leaders)
    assert db.balance(a)==95000
    with pytest.raises(db.RuleError):
        db.lock(db.new_id(), [a,b], 1, mode="ranked")
    m=db.new_id()
    db.lock(m, [a,b], 0)
    db.settle(m, a, "yield", [])
    assert db.profile(a)["rating"] == 1016

@pytest.mark.parametrize("n", [2,3,4,5,6,7,8])
def test_bracket_all_sizes(n):
    players=[user() for _ in range(n)]
    code=tournaments.create(players[0])["code"]
    for u in players[1:]:
        tournaments.join(code,u)
    t=tournaments.active[code]
    t.begin(players[0])
    size=1 << (n-1).bit_length()
    assert len(t.rounds[0])==size//2
    assert sum(m["status"] == "bye" for m in t.rounds[0])==size-n
    seen=0
    while t.state=="active":
        matches=[m for m in t.rounds[-1] if m["status"]=="playing"]
        assert matches
        for m in matches:
            r=rooms.rooms[m["code"]]
            assert r.accepted and r.mode=="tournament"
            ready(r)
            r.finish(0,"yield")
            seen+=1
    assert t.state=="completed" and seen==n-1
    champ=t.champion
    assert champ in players
    assert db.profile(champ)["tournament_wins"]==1
    assert db.balance(champ)==105000 and t.reward==10000
    assert db.tournament_award(t.id, champ)==10000
    assert db.profile(champ)["tournament_wins"]==1
    assert db.tournament_award(db.new_id(), champ)==0
    assert db.profile(champ)["tournament_wins"]==2

def test_tie_and_setup_forfeit_and_access_controls():
    a,b,c=user(),user(),user()
    code=tournaments.create(a)["code"]
    tournaments.join(code,b)
    t=tournaments.active[code]
    with pytest.raises(db.RuleError):
        t.begin(b)
    with pytest.raises(db.RuleError):
        tournaments.get(code,c)
    with pytest.raises(db.RuleError):
        rooms.create(a)
    t.begin(a)
    match=t.rounds[-1][0]
    r=rooms.rooms[match["code"]]
    ready(r)
    r.finish(None,"time")
    assert match["attempt"]==2
    second=rooms.rooms[match["code"]]
    assert second.code!=r.code
    # countdown cancellation retains a walkover without invalid settlement
    ready(second)
    second.state="countdown"
    second.event(second.people[1],dict(type="leave",id=second.ms))
    assert second.state=="cancelled"
    assert t.state=="cancelled"  # no genuine win, no free trophy exploitation
    assert db.balance(a)==95000 and db.balance(b)==95000

def test_http_tournament_flow():
    with TestClient(app) as c:
        h={"origin":"http://testserver","x-game":"punju"}
        session=[]
        for _ in range(3):
            response=c.post("/api/register",headers=h,json={"name":"r"+uuid4().hex[:10],"password":"test-only-password"})
            assert response.status_code==200
            assert c.post("/api/buy",headers=h,json={"item":"r0"}).status_code==200
            assert c.post("/api/equip",headers=h,json={"item":"r0"}).status_code==200
            session.append(c.cookies["session"])
        def select(i):
            c.cookies.clear()
            c.cookies.set("session",session[i])
        select(0)
        code=c.post("/api/tournaments",headers=h,json={}).json()["code"]
        for i in [1,2]:
            select(i)
            assert c.post("/api/tournament-join",headers=h,json={"code":code}).status_code==200
            assert c.get("/api/me").json()["tournament"]==code
        assert c.post("/api/tournament-start",headers=h,json={"code":code}).status_code==409
        select(0)
        response=c.post("/api/tournament-start",headers=h,json={"code":code})
        assert response.status_code==200 and len(response.json()["rounds"][0])==2
        for i in [0,1,2]:
            select(i)
            assert c.get("/api/tournaments/"+code).status_code==200
        assert c.get("/api/ranked-leaders").status_code==200


def test_ranked_guest_existing_rating():
    a,b=user(),user()
    with db.tx() as run:
        run("UPDATE users SET rating=1400 WHERE id=:u",u=b)
    code=rooms.create(a,"ranked")
    rooms.join(code,b)
    r=rooms.rooms[code]
    assert r.people[1].rating==1400
    ready(r)
    r.finish(1,"yield")
    assert r.people[1].rating_delta == db.profile(b)["rating"]-1400
