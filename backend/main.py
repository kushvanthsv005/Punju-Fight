import asyncio
import json
import os
import secrets
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager, suppress

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import (
    Depends,
    FastAPI,
    HTTPException,
    Request,
    Response,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import db, rooms
from .db import RuleError, require

secret = os.getenv("JWT_SECRET") or secrets.token_hex(48)
secure = os.getenv("SECURE_COOKIE", "false").lower() == "true"
if len(secret) < 32:
    raise RuntimeError("Choose a JWT_SECRET of at least 32 random bytes")
hasher = PasswordHasher()
dummy = hasher.hash(secrets.token_hex())
limits = defaultdict(deque)


def allow(key, limit, period=60):
    t = time.monotonic()
    q = limits[key]
    while q and q[0] < t - period:
        q.popleft()
    if len(q) >= limit:
        return False
    q.append(t)
    if len(limits) > 10000:
        for k in list(limits):
            if not limits[k] or limits[k][-1] < t - 120:
                del limits[k]
    return True


@asynccontextmanager
async def lifespan(app):
    db.init()
    task = asyncio.create_task(rooms.simulate())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task
        rooms.rooms.clear()
        tickets.clear()


app = FastAPI(title="Punju Fight", lifespan=lifespan)


@app.exception_handler(RuleError)
async def invalid(_, e):
    return JSONResponse({"detail": str(e)}, 409)


def origin_ok(req):
    origin = req.headers.get("origin", "")
    public = os.getenv("PUBLIC_ORIGIN", "").strip().rstrip("/")
    if public:
        return origin == public
    return origin == ("https://" if secure else "http://") + req.headers.get("host", "")


@app.middleware("http")
async def guard(req: Request, call_next):
    if req.url.path.startswith("/api/"):
        if req.method == "POST" and (
            (req.headers.get("origin") and not origin_ok(req))
            or req.headers.get("x-game") != "punju"
        ):
            return JSONResponse({"detail": "Origin denied"}, 403)
        addr = req.client.host
        auth = req.url.path in ["/api/register", "/api/login"]
        if not allow(("account" if auth else "api", addr), 24 if auth else 360):
            return JSONResponse({"detail": "Too many requests. Wait a minute."}, 429)
    resp = await call_next(req)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "no-referrer"
    if req.url.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


class Credentials(BaseModel):
    name: str = Field(pattern=r"^[A-Za-z0-9_]{3,18}$")
    password: str = Field(min_length=8, max_length=128)


class Item(BaseModel):
    item: str = Field(max_length=8)


class Code(BaseModel):
    code: str = Field(pattern=r"^[A-Z0-9]{8}$")


def decode(token):
    try:
        return jwt.decode(
            token or "",
            secret,
            algorithms=["HS256"],
            options={"require": ["exp", "sub", "jti"]},
        )
    except jwt.PyJWTError:
        return None


def valid(claim):
    if not claim or claim["exp"] <= db.now():
        return False
    with db.tx() as run:
        return bool(
            run(
                "SELECT 1 FROM sessions WHERE id=:s AND uid=:u AND expires>:t",
                s=claim["jti"],
                u=claim["sub"],
                t=db.now(),
            ).first()
        )


def user(req: Request):
    claim = decode(req.cookies.get("session"))
    if not valid(claim):
        raise HTTPException(401, "Please log in")
    return claim["sub"]


def session(uid, resp):
    sid = db.new_id()
    expires = db.now() + 86400
    with db.tx() as run:
        run("INSERT INTO sessions VALUES(:s,:u,:t)", s=sid, u=uid, t=expires)
    token = jwt.encode(dict(sub=uid, jti=sid, exp=expires), secret, algorithm="HS256")
    resp.set_cookie(
        "session", token, httponly=True, samesite="strict", secure=secure, max_age=86400
    )
    return db.profile(uid)


@app.post("/api/register")
def register(c: Credentials, response: Response):
    return session(db.register(c.name.lower(), hasher.hash(c.password)), response)


@app.post("/api/login")
def login(c: Credentials, response: Response):
    with db.tx() as run:
        account = run(
            "SELECT id,password_hash FROM users WHERE name=:n", n=c.name.lower()
        ).first()
    try:
        hasher.verify(account.password_hash if account else dummy, c.password)
    except VerificationError:
        raise HTTPException(401, "Incorrect username or password")
    if not account:
        raise HTTPException(401, "Incorrect username or password")
    return session(account.id, response)


@app.post("/api/logout")
async def logout(request: Request, response: Response):
    c = decode(request.cookies.get("session"))
    if c:
        with db.tx() as run:
            run("DELETE FROM sessions WHERE id=:s", s=c["jti"])
    response.delete_cookie("session")
    return {}


@app.get("/api/me")
async def me(uid=Depends(user)):
    return {**db.profile(uid), "room": getattr(rooms.current(uid), "code", None)}


@app.get("/api/leaders")
def leaders(uid=Depends(user)):
    with db.tx() as run:
        return [
            dict(x)
            for x in run(
                "SELECT name,wins,losses,draws,rank() OVER (ORDER BY wins DESC,losses) AS rank FROM users ORDER BY wins DESC,losses,name LIMIT 50"
            ).mappings()
        ]


@app.post("/api/buy")
async def buy(body: Item, uid=Depends(user)):
    db.buy(uid, body.item)
    return updated(uid)


def updated(uid):
    profile = db.profile(uid)
    room = rooms.current(uid)
    if room:
        peer = room.member(uid)
        peer.balance = profile["balance"]
        peer.badge = profile["daily"]["badge"]
        if room.state in rooms.setup and peer.balance < peer.stake:
            peer.stake = 0
            room.revise()
    return profile


@app.post("/api/daily")
async def daily(uid=Depends(user)):
    amount = db.claim(uid)
    return dict(profile=updated(uid), amount=amount)


@app.post("/api/equip")
async def equip(body: Item, uid=Depends(user)):
    r = rooms.current(uid)
    require(not r or r.state in rooms.setup, "Loadout locked")
    kit = db.equip(uid, body.item)
    if r:
        r.member(uid).kit = kit
        r.revise()
    return db.profile(uid)


@app.post("/api/rooms")
async def create(uid=Depends(user)):
    return {"code": rooms.create(uid)}


@app.post("/api/join")
async def join(body: Code, uid=Depends(user)):
    require(allow(("join", uid), 15), "Try again in a minute")
    return {"code": rooms.join(body.code, uid)}


# A Vercel rewrite carries the ordinary session cookie on HTTPS requests.
# Direct WSS from another host exchanges it for a short-lived, single-use proof.
tickets = {}


@app.post("/api/ws-ticket")
async def issue(body: Code, req: Request, uid=Depends(user)):
    require(origin_ok(req), "Origin denied")
    r = rooms.rooms.get(body.code)
    require(r and r.member(uid), "Room unavailable")
    require(allow(("ticket", uid), 35), "Try again in a minute")
    now = rooms.clock()
    for token in list(tickets):
        if tickets[token][0] <= now:
            del tickets[token]
    token = secrets.token_urlsafe(32)
    tickets[token] = (
        now + 20,
        body.code,
        req.headers["origin"],
        decode(req.cookies.get("session")),
    )
    return {"ticket": token}


@app.websocket("/ws/{code}")
async def websocket(ws: WebSocket, code: str):
    claim = decode(ws.cookies.get("session"))
    protocols = ws.scope.get("subprotocols", [])
    ticket = next((s[3:] for s in protocols if s.startswith("pf.")), None)
    if ticket is not None:
        entry = tickets.pop(ticket, None)
        claim = (
            entry[3]
            if entry
            and entry[0] > rooms.clock()
            and entry[1] == code
            and entry[2] == ws.headers.get("origin")
            and "punju" in protocols
            else None
        )
    r = rooms.rooms.get(code)
    if (
        not origin_ok(ws)
        or not allow(("ws", ws.client.host), 60)
        or not valid(claim)
        or not r
        or not (p := r.member(claim["sub"]))
    ):
        await ws.close(1008)
        return
    await ws.accept(subprotocol="punju" if ticket else None)
    p.disconnect()
    if r.state in rooms.setup:
        r.revise()
    queue = p.queue = asyncio.Queue(6)
    p.seen = rooms.clock()
    p.seq = -1
    p.sent = 0

    async def writer():
        try:
            while True:
                msg = await queue.get()
                if msg is None:
                    break
                await asyncio.wait_for(ws.send_text(msg), 2)
        finally:
            with suppress(Exception):
                await ws.close(4001)

    task = asyncio.create_task(writer())
    checked = p.seen
    try:
        while p.queue is queue:
            raw = await asyncio.wait_for(ws.receive_text(), 12)
            if p.queue is not queue:
                break
            p.seen = rooms.clock()
            if len(raw) > 512 or not allow(("packets", p.uid), 70, 1):
                break
            if p.seen - checked >= 2:
                if not valid(claim):
                    break
                checked = p.seen
            try:
                m = json.loads(raw)
                require(isinstance(m, dict))
                r.event(p, m)
            except (ValueError, RuleError) as e:
                p.send(json.dumps(dict(type="error", detail=str(e)[:100])))
    except (WebSocketDisconnect, RuntimeError, TimeoutError, KeyError):
        pass
    finally:
        if p.queue is queue:
            p.disconnect()
            if r.state in rooms.setup:
                r.revise()
        task.cancel()
        with suppress(asyncio.CancelledError, Exception):
            await task


dist = db.root / "frontend/dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True))
