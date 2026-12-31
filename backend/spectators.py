"""Read-only audience access. No audience member is added to a Room or Peer."""
from . import rooms, tournaments

# Separate from Room queues, player presence, input, and settlement.
watching = set()
MAX_VIEWERS = 12

def allowed(room, uid):
    if not room or room.state == "cancelled" or room.member(uid) or rooms.current(uid):
        return False
    if room.tournament:
        tournament = tournaments.active.get(room.tournament)
        return bool(tournament and uid in tournament.members)
    # The unguessable private room code is the invitation for an authenticated viewer.
    return True

def reserve(room, uid):
    key = (room.code, uid)
    if key in watching or any(u == uid for _, u in watching):
        return False
    if sum(c == room.code for c, _ in watching) >= MAX_VIEWERS:
        return False
    watching.add(key)
    return True

def release(code, uid):
    watching.discard((code, uid))

# Explicit allowlist: only the visualized match state, never a user ID, wallet,
# rating, stake, readiness, session, connection queue, controls, or loadout history.
FIGHTER_FIELDS = (
    "bird", "meter", "boost", "buff", "ward", "air", "chain", "window",
    "best", "recoil", "knock", "slow", "serial", "events", "x", "z",
    "hp", "sp", "move", "age", "speed", "armor", "power", "regen", "cd",
    "flash", "hits", "blocks", "damage", "dx", "dz",
)

def fighter_view(fighter):
    view = {k: fighter[k] for k in FIGHTER_FIELDS if k in fighter and k != "events"}
    view["events"] = [
        {k: event[k] for k in ("id", "kind", "life", "value") if k in event}
        for event in fighter.get("events", [])
    ]
    return view

def snapshot(room):
    visible = room.state in ("countdown", "active", "completed") and len(room.fighters) == 2
    return dict(
        type="watch-state",
        code=room.code,
        id=room.ms,
        mode=room.mode,
        state=room.state,
        arena=room.arena,
        frames=room.ticks,
        paused=room.state in ("countdown", "active") and any(not p.queue for p in room.people),
        people=[dict(name=p.name, kit=dict(p.kit) if visible else {}) for p in room.people],
        f=[fighter_view(f) for f in room.fighters] if visible else [],
        result=dict(winner=room.result["winner"], reason=room.result["reason"]) if room.result and visible else None,
    )
