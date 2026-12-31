import asyncio
import json
import logging
import math
import secrets
import time
from dataclasses import dataclass, field

from . import combat, db
from .db import RuleError, require

rooms = {}
closed = ("completed", "cancelled")
setup = ("waiting", "ready")
grace = 25
round_ticks = 60 * combat.HZ
clock = time.monotonic


@dataclass
class Peer:
    uid: str
    name: str
    kit: dict
    ready: bool = False
    stake: int = 0
    balance: int = 0
    rating: int = 1000
    rating_delta: int = 0
    loaded: bool = False
    badge: bool = False
    again: bool = False
    seq: int = -1
    lag: int = 0
    last: float = 0
    seen: float = field(default_factory=clock)
    missing: float = field(default_factory=clock)
    control: tuple = (0, 0, 0)
    tap: int = 0
    queue: object = None
    ping: str = ""
    sent: float = 0

    def view(self):
        return dict(
            name=self.name,
            kit=self.kit,
            ready=self.ready,
            stake=self.stake,
            balance=self.balance,
            rating=self.rating,
            ratingDelta=self.rating_delta,
            loaded=self.loaded,
            badge=self.badge,
            online=self.queue is not None,
            again=self.again,
            lag=self.lag,
        )

    def disconnect(self):
        if self.queue is not None:
            self.send(None)
            self.queue = None
            self.missing = clock()
        self.ready = self.loaded = False
        self.control = (0, 0, 0)
        self.tap = 0

    def send(self, data):
        if self.queue is None:
            return
        if self.queue.full():
            self.queue.get_nowait()
        self.queue.put_nowait(data)

    def sample(self):
        x, z, b = self.control
        if clock() - self.last > 0.33:
            x = z = b = 0
        b |= self.tap
        self.tap = 0
        return (x, z, b)


def player(uid):
    p = db.profile(uid)
    require("bird" in p["loadout"], "Select a rooster first")
    return Peer(
        uid, p["name"], p["loadout"], balance=p["balance"], rating=p["rating"], badge=p["daily"]["badge"]
    )


def current(uid):
    return next(
        (
            r
            for r in rooms.values()
            if r.state not in closed and any(p.uid == uid for p in r.people)
        ),
        None,
    )


def create(uid, mode="friendly"):
    from . import tournaments
    require(mode in ("friendly", "ranked"), "Unknown mode")
    require(not tournaments.current(uid), "Leave your tournament first")
    require(not current(uid), "Already in a room")
    alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
    while True:
        code = "".join(secrets.choice(alphabet) for _ in range(8))
        if code not in rooms and code not in tournaments.active:
            break
    rooms[code] = Room(code, player(uid), mode=mode)
    return code


def join(code, uid):
    from . import tournaments
    require(not tournaments.current(uid), "Leave your tournament first")
    r = rooms.get(code)
    require(r is not None and r.state not in closed, "Room unavailable")
    if any(p.uid == uid for p in r.people):
        return code
    require(not current(uid), "Already in a room")
    require(r.mode != "tournament" and r.state == "waiting" and len(r.people) == 1, "Room unavailable")
    r.people.append(player(uid))
    r.state = "ready"
    r.revise()
    return code


class Room:
    def __init__(self, code, host, mode="friendly", tournament=None):
        self.code = code
        self.mode = mode
        self.tournament = tournament
        self.people = [host]
        self.reset()

    def reset(self):
        self.ms = db.new_id()
        self.state = "waiting" if len(self.people) == 1 else "ready"
        self.revision = 0
        self.born = clock()
        self.ticks = 0
        self.result = None
        self.fighters = []
        self.stake = 0
        self.arena = 0
        # Compatibility field for old clients: arena selection is authoritative
        # as soon as the host chooses it, never contingent on a guest vote.
        self.accepted = True
        for p in self.people:
            p.ready = p.again = False
            p.stake = 0
            profile = db.profile(p.uid)
            p.kit = profile["loadout"]
            p.balance = profile["balance"]
            p.rating = profile["rating"]
            p.rating_delta = 0
            p.badge = profile["daily"]["badge"]
            p.loaded = False
            p.control = (0, 0, 0)
            p.tap = 0

    def revise(self):
        self.revision += 1
        for p in self.people:
            p.ready = False

    def member(self, uid):
        return next((p for p in self.people if p.uid == uid), None)

    def snapshot(self):
        missing = [p.missing for p in self.people if p.queue is None]
        return dict(
            type="state",
            code=self.code,
            mode=self.mode,
            tournament=self.tournament,
            id=self.ms,
            version=self.revision,
            arena=self.arena,
            accepted=self.accepted,
            state=self.state,
            people=[p.view() for p in self.people],
            pause=max(1, math.ceil((180 if self.tournament and self.state in setup else grace) + min(missing) - clock()))
            if missing and self.state not in closed
            else 0,
            frames=self.ticks,
            f=self.fighters,
            result=self.result,
            stake=self.stake,
        )

    def finish(self, index, reason, void=False):
        if self.state in closed:
            return
        if self.state in setup:
            void = True
        else:
            stats = [
                dict(
                    **{k: f[k] for k in ("hp", "hits", "blocks", "damage", "best")},
                    name=p.name,
                    kit=p.kit,
                )
                for p, f in zip(self.people, self.fighters)
            ]
            db.settle(
                self.ms,
                None if index is None or void else self.people[index].uid,
                reason,
                stats,
                void,
            )
        for peer in self.people:
            peer.balance = db.balance(peer.uid)
            if self.mode == "ranked":
                rating = db.profile(peer.uid)["rating"]
                peer.rating_delta = rating - peer.rating
                peer.rating = rating
        self.state = "cancelled" if void else "completed"
        self.born = clock()
        self.result = dict(winner=index, reason=reason)
        if self.tournament:
            from . import tournaments
            tournaments.finished(self, index, reason, void)

    def event(self, p, m):
        require(self.member(p.uid) is p and p.queue is not None)
        t = m.get("type")
        if t == "pong":
            if p.ping and m.get("nonce") == p.ping:
                p.lag = min(9999, round((clock() - p.sent) * 1000))
                p.ping = ""
            return
        require(m.get("id") == self.ms, "Round changed")
        if t == "input":
            if self.state != "active" or not all(q.queue for q in self.people):
                return
            x, z, b, seq = [m.get(k) for k in ("x", "z", "buttons", "seq")]
            require(all(type(n) in (float, int) and -1 <= n <= 1 for n in (x, z)))
            require(
                type(b) == int
                and 0 <= b < 2048
                and type(seq) == int
                and p.seq < seq < 2**53
            )
            mode = m.get("mode", 0)
            require(type(mode) == int and 0 <= mode <= 3)
            if b & 64:
                b |= mode << 11
            p.seq = seq
            p.control = x, z, b
            if b & 64:
                p.tap &= 2047
            p.tap |= b
            p.last = clock()
        elif t == "leave":
            self.finish(
                1 - self.people.index(p) if self.state == "active" or self.tournament else None,
                "forfeit" if self.state == "active" else "cancelled",
                self.state != "active",
            )
        elif t == "rematch":
            require(
                self.state == "completed" and self.mode != "tournament"
                and all(q.queue and not current(q.uid) for q in self.people),
                "Opponent unavailable",
            )
            p.again = True
            if all(q.again for q in self.people):
                self.reset()
        else:
            # A background load may finish while a peer joins or changes stake.
            # Stale acknowledgements do nothing. The client retries for the latest revision.
            if t == "loaded" and m.get("version") != self.revision:
                return
            require(
                self.state in setup and m.get("version") == self.revision,
                "Review the latest selections",
            )
            if t == "arena":
                require(self.mode != "tournament", "Tournament arena is fixed")
                require(p is self.people[0], "Only the host can change the arena")
                n = m.get("value")
                require(type(n) is int and -1 <= n < 8, "Unknown arena")
                selected = n if n >= 0 else secrets.randbelow(8)
                if selected != self.arena:
                    self.arena = selected
                    for seat in self.people:
                        seat.loaded = False
                    # A new arena invalidates both prior ready votes.
                    self.revise()
            elif t == "loaded":
                require(type(m.get("value")) is int and m["value"] == self.arena)
                p.loaded = True
            elif t == "accept":
                require(
                    len(self.people) == 2
                    and p is self.people[1]
                    and p.loaded
                    and m.get("value") == self.arena,
                    "Review the arena first",
                )
                # A legacy guest acceptance is harmless and does not change
                # readiness or the revision. New clients never send this event.
                return
            elif t == "stake":
                value = m.get("value")
                require(
                    type(value) is int and 0 <= value <= db.MAX_STAKE,
                    "Enter a valid whole number",
                )
                require(self.mode == "friendly" or value == 0, "Competition matches are free")
                p.balance = db.balance(p.uid)
                require(value <= p.balance, "Insufficient coins")
                p.stake = value
                self.revise()
            elif t == "ready":
                require(
                    len(self.people) == 2
                    and all(q.queue and q.stake == p.stake for q in self.people),
                    "Match both stakes first",
                )
                require(
                    all(q.loaded for q in self.people),
                    "Both players must load the arena",
                )
                require(type(m.get("value")) is bool)
                p.ready = m["value"]
                if not p.ready:
                    # A prior ready frame cannot re-confirm after an explicit reversal.
                    self.revision += 1
                if all(q.ready for q in self.people):
                    fighters = [
                        combat.fighter(q.kit, i, gear_enabled=self.mode == "friendly")
                        for i, q in enumerate(self.people)
                    ]
                    try:
                        db.lock(
                            self.ms, [q.uid for q in self.people], p.stake, self.arena, self.mode
                        )
                        for q in self.people:
                            q.balance -= p.stake
                    except RuleError:
                        for q in self.people:
                            q.balance = db.balance(q.uid)
                        self.revise()
                        raise
                    self.fighters = fighters
                    self.stake = p.stake
                    self.state = "countdown"
                    self.ticks = -5 * combat.HZ
            else:
                raise RuleError("Unknown action")

    def tick(self):
        now = clock()
        if self.state in closed:
            if now - self.born > 180:
                for p in self.people:
                    p.disconnect()
                rooms.pop(self.code, None)
                return
        else:
            if self.state in setup and now - self.born > 600:
                self.finish(None, "expired", True)
            missing = [p for p in self.people if not p.queue]
            if missing and now - min(p.missing for p in missing) > (180 if self.tournament and self.state in setup else grace):
                if len(missing) == 1 and (self.state == "active" or self.tournament):
                    self.finish(1 - self.people.index(missing[0]), "timeout", self.state != "active")
                else:
                    self.finish(None, "disconnect", True)
            if not missing and self.state in ("active", "countdown"):
                self.ticks += 1
                if self.state == "countdown":
                    if self.ticks >= 0:
                        self.state = "active"
                else:
                    paused = self.fighters[0]["slow"] in (12, 11, 9, 8, 6, 4)
                    if not combat.step(
                        self.fighters,
                        [] if paused else [p.sample() for p in self.people],
                    ):
                        self.ticks -= 1
                    a, b = [f["hp"] for f in self.fighters]
                    if not min(a, b) or self.ticks >= round_ticks:
                        self.finish(
                            None if a == b else int(b > a),
                            "time" if min(a, b) else "yield",
                        )
        if (
            self.state not in ("active", "countdown")
            and now - getattr(self, "broadcast", 0) < 0.12
        ):
            return
        self.broadcast = now
        payload = json.dumps(self.snapshot(), separators=(",", ":"))
        for p in self.people:
            if not p.queue:
                continue
            if now - p.seen > 8:
                p.disconnect()
                if self.state in setup:
                    self.revise()
            elif now - p.sent > 2:
                p.ping = secrets.token_hex(6)
                p.sent = now
                p.send(json.dumps(dict(type="ping", nonce=p.ping)))
            p.send(payload)


async def simulate():
    deadline = clock()
    while True:
        for r in list(rooms.values()):
            try:
                r.tick()
            except Exception:
                logging.exception("Simulation failure")
                try:
                    r.finish(None, "interrupted", True)
                except Exception:
                    logging.exception("Retrying database recovery")
        from . import tournaments
        tournaments.expire()
        deadline = max(clock() - 0.15, deadline + 1 / combat.HZ)
        await asyncio.sleep(max(0, deadline - clock()))
