"""Single-worker tournament brackets. No entry fees, and no player-supplied results."""
import secrets
from . import db, rooms
from .db import require

active = {}
ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"

def code_for():
    while True:
        code = "".join(secrets.choice(ALPHABET) for _ in range(8))
        if code not in active and code not in rooms.rooms:
            return code

def current(uid):
    return next((t for t in active.values() if t.state in ("waiting", "active") and uid in t.members), None)

def create(uid):
    require(not current(uid) and not rooms.current(uid), "Already in a room or tournament")
    peer = rooms.player(uid)
    code = code_for()
    active[code] = Tournament(code, peer)
    return active[code].view(uid)

def get(code, uid):
    t = active.get(code)
    require(t is not None and uid in t.members, "Tournament unavailable")
    return t

def join(code, uid):
    t = active.get(code)
    require(t is not None and t.state == "waiting", "Tournament unavailable")
    if uid not in t.members:
        require(not current(uid) and not rooms.current(uid), "Already in a room or tournament")
        require(len(t.members) < 8, "Tournament is full")
        t.members[uid] = rooms.player(uid).name
    return t.view(uid)

class Tournament:
    def __init__(self, code, peer):
        self.id = db.new_id()
        self.code, self.host = code, peer.uid
        self.members = {peer.uid: peer.name}
        self.state = "waiting"
        self.rounds = []
        self.champion = None
        self.reward = 0
        self.born = rooms.clock()
        self.finished_at = None

    def view(self, uid):
        from . import spectators
        room = rooms.current(uid)
        return dict(code=self.code, state=self.state, host=self.host == uid,
                    members=list(self.members.values()), champion=self.members.get(self.champion),
                    reward=self.reward, match=room.code if room and room.tournament == self.code else None,
                    rounds=[[dict(a=self.members.get(m["a"]), b=self.members.get(m["b"]),
                                  winner=self.members.get(m["winner"]), status=m["status"],
                                  attempt=m["attempt"],
                                  watchCode=m["code"] if m["status"] == "playing" and spectators.allowed(rooms.rooms.get(m["code"]), uid) else None)
                             for m in round_] for round_ in self.rounds])

    def begin(self, uid):
        require(uid == self.host and self.state == "waiting", "Only the host can start")
        require(2 <= len(self.members) <= 8, "Need 2–8 players")
        require(all(not rooms.current(u) for u in self.members), "A player is already in a room")
        entrants = list(self.members)
        secrets.SystemRandom().shuffle(entrants)
        self.state = "active"
        self.next_round(entrants, first=True)
        return self.view(uid)

    def next_round(self, entrants, first=False):
        if len(entrants) < 2:
            if entrants and any(m["status"] == "won" for rnd in self.rounds for m in rnd):
                self.champion = entrants[0]
                self.reward = db.tournament_award(self.id, self.champion)
                self.state = "completed"
            else:
                self.state = "cancelled"
            self.finished_at = rooms.clock()
            return
        # Spread fair random byes in first stage; remaining stages are power-of-two.
        size = 1 << (len(entrants) - 1).bit_length()
        bye_count = size - len(entrants)
        matches = []
        for u in entrants[:bye_count]:
            matches.append(dict(a=u, b=None, winner=u, status="bye", code=None, attempt=0))
        rest = entrants[bye_count:]
        for i in range(0, len(rest), 2):
            matches.append(dict(a=rest[i], b=rest[i+1], winner=None,
                                status="playing", code=None, attempt=0))
        self.rounds.append(matches)
        for m in matches:
            if m["status"] == "playing":
                self.spawn(m)

    def spawn(self, m):
        code = code_for()
        a, b = rooms.player(m["a"]), rooms.player(m["b"])
        r = rooms.Room(code, a, mode="tournament", tournament=self.code)
        r.people.append(b)
        r.reset()
        r.arena = secrets.randbelow(8)
        r.accepted = True
        rooms.rooms[code] = r
        m["code"] = code
        m["attempt"] += 1

    def leave(self, uid):
        require(self.state == "waiting", "Tournament already started")
        del self.members[uid]
        if uid == self.host:
            self.state = "cancelled"
            self.finished_at = rooms.clock()
        return {}

    def result(self, room, index, reason, void):
        if self.state != "active" or not self.rounds:
            return
        match = next((m for m in self.rounds[-1] if m["code"] == room.code and m["status"] == "playing"), None)
        if match is None:
            return
        # A genuine tie gets a fresh match. Three consecutive ties eliminate both
        # rather than picking an arbitrary winner.
        if index is None and not void and match["attempt"] < 3:
            self.spawn(match)
            return
        winner = room.people[index].uid if index is not None else None
        match["winner"] = winner
        match["status"] = "won" if winner and not void else "walkover" if winner else "void"
        if any(m["status"] == "playing" for m in self.rounds[-1]):
            return
        self.next_round([m["winner"] for m in self.rounds[-1] if m["winner"]])

def finished(room, index, reason, void):
    t = active.get(room.tournament)
    if t:
        t.result(room, index, reason, void)

def expire():
    now = rooms.clock()
    for code, t in list(active.items()):
        if t.state == "waiting" and now - t.born > 900:
            t.state = "cancelled"
            t.finished_at = now
        if t.finished_at is not None and now - t.finished_at > 600:
            del active[code]
