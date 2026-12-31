"""30Hz authoritative arcade rules. One player may choose inputs, never their effects."""

import json
import math

from .db import items, root

HZ = 30
SIG = json.loads((root / "frontend/src/signatures.json").read_text(encoding="utf8"))
assert set(SIG) == {k for k, v in items.items() if v["slot"] == "bird"}
ACTIONS = (
    "attack",
    "jump",
    "dodge",
    "special",
    "block",
    "combo",
    "boost",
    "ultimate",
    "left",
    "right",
)
DURATION = {
    "attack": 12,
    "jump": 21,
    "dodge": 10,
    "combo": 31,
    "boost": 7,
    "ultimate": 32,
    "left": 18,
    "right": 21,
}
BOOST = ("speed", "power", "shield", "stamina")


# Only catalog items actually equipped in the correct slot contribute.
# Identical limits for each rarity keep these fictional game bonuses modest.
GEAR_LIMITS = {"blade": {"power": 1}, "guard": {"armor": 1},
               "skin": {"speed": 0.12, "regen": 1}}


def gear_bonus(kit, enabled=True):
    bonus = dict(power=0, armor=0, speed=0, regen=0)
    if not enabled:
        return bonus
    for slot, caps in GEAR_LIMITS.items():
        identifier = kit.get(slot)
        item = items.get(identifier) if isinstance(identifier, str) else None
        if item and item["slot"] == slot:
            for attr, cap in caps.items():
                value = item.get("bonus", {}).get(attr, 0)
                if type(value) in (float, int) and math.isfinite(value):
                    bonus[attr] += min(cap, max(0, value))
    return bonus


def fighter(kit, side, gear_enabled=True):
    bird = kit["bird"]
    energy, speed, armor, power = items[bird]["stats"]
    gear = gear_bonus(kit, gear_enabled)
    return dict(
        bird=bird,
        x=-2.4 if not side else 2.4,
        z=0,
        hp=100,
        max=100,
        sp=100,
        move="idle",
        age=0,
        speed=3.6 + (speed - 75) * 0.035 + gear["speed"],
        armor=(armor - 75) * 0.035 + gear["armor"],
        power=(power - 75) * 0.05 + gear["power"],
        regen=18 + (energy - 75) * 0.24 + gear["regen"],
        cd=[0] * 10,
        flash=0,
        hits=0,
        blocks=0,
        damage=0,
        dx=0,
        dz=0,
        meter=0,
        boost="",
        buff=0,
        ward=0,
        air=False,
        chain=0,
        window=0,
        best=0,
        recoil=0,
        knock=0,
        slow=0,
        serial=0,
        events=[],
    )


def emit(p, kind, n=0):
    p["serial"] += 1
    p["events"].append(dict(id=p["serial"], kind=kind, value=n, life=18))
    p["events"] = p["events"][-7:]


def charge(p, value):
    p["meter"] = min(100, p["meter"] + value)


def clamp(p):
    d = max(1, math.hypot(p["x"], p["z"]) / 5)
    p["x"] /= d
    p["z"] /= d


def advance(p, c, other):
    x, z, buttons = c
    n = max(1, math.hypot(x, z))
    x, z = x / n, z / n
    spec = SIG[p["bird"]]
    p["events"] = [dict(e, life=e["life"] - 1) for e in p["events"] if e["life"] > 1]
    p["cd"] = [max(0, k - 1) for k in p["cd"]]
    for k in ("flash", "window", "recoil", "ward", "buff"):
        p[k] = max(0, p[k] - 1)
    if not p["buff"]:
        p["boost"] = ""
    if not p["window"]:
        p["chain"] = 0
    p["age"] += 1
    if (
        p["move"] == "jump"
        and p["age"] <= 7
        and buttons & 1
        and not p["air"]
        and not p["cd"][0]
        and p["sp"] >= 12
    ):
        p["air"] = True
        p["cd"][0] = 19
        p["sp"] -= 12
        emit(p, "air")
    if buttons & 1024 and not p["cd"][0] and not p["cd"][1] and p["sp"] >= 24:
        buttons |= 3
    if p["age"] >= (
        spec["wind"] + 12 if p["move"] == "special" else DURATION.get(p["move"], 0)
    ):
        if p["move"] in ("jump", "left", "right"):
            emit(p, "land")
        p["move"] = "run" if x or z else "idle"
        p["age"] = 0
        p["air"] = False
        for i, cost, cool, meter in (
            (2, 19, 32, 0),
            (7, 0, 360, 100),
            (6, 0, 300, 35),
            (1, 12, 30, 0),
            (3, spec["cost"], spec["cd"], 0),
            (5, 28, 81, 0),
            (8, 18, 42, 0),
            (9, 22, 51, 0),
            (0, 12, 19, 0),
        ):
            if (
                not buttons & (1 << i)
                or p["cd"][i]
                or p["sp"] < cost
                or p["meter"] < meter
            ):
                continue
            p["move"] = ACTIONS[i]
            p["sp"] -= cost
            p["cd"][i] = cool
            p["meter"] -= meter
            if i == 6:
                p["boost"] = BOOST[(buttons >> 11) & 3]
                p["buff"] = 120
            if i == 3 and spec["style"] == "divine":
                p["ward"] = 40
            if i == 1 and buttons & 1 and not p["cd"][0] and p["sp"] >= 12:
                p["air"] = True
                p["sp"] -= 12
                p["cd"][0] = 19
            if i == 2:
                if x == z == 0:
                    x, z = p["x"] - other[0], p["z"] - other[1]
                    d = max(0.01, math.hypot(x, z))
                    x, z = x / d, z / d
                p["dx"], p["dz"] = x, z
            emit(p, p["move"])
            break
        else:
            if buttons & 16 and p["sp"] >= 1:
                p["move"] = "block"
                p["sp"] -= 0.55
    m = p["move"]
    if m in ("idle", "run", "jump"):
        p["sp"] = min(100, p["sp"] + p["regen"] / HZ)
    if p["boost"] == "stamina":
        p["sp"] = min(100, p["sp"] + 0.65)
    v = p["speed"] * {
        "attack": 0.4,
        "left": 0.46,
        "right": 0.36,
        "special": 0.32,
        "block": 0.26,
        "combo": 0.41,
        "ultimate": 0.29,
    }.get(m, 1)
    if p["boost"] == "speed":
        v *= 1.3
    if m == "dodge":
        x, z, v = p["dx"], p["dz"], 7.5
    if m == "special" and spec["style"] in ("dash", "surge") and 2 <= p["age"] <= 6:
        x, z = other[0] - p["x"], other[1] - p["z"]
        d = max(0.01, math.hypot(x, z))
        x, z, v = x / d, z / d, 7.2
    p["x"] += x * v / HZ
    p["z"] += z * v / HZ
    clamp(p)


def strike(p):
    m, a = p["move"], p["age"]
    sig = SIG[p["bird"]]
    if m == "left" and a == 7:
        return (2.79, 14, 0.48, "leftHit")
    if m == "right" and a == 10:
        return (2.91, 17, 0.69, "rightHit")
    if m == "attack" and a == 5:
        return (2.55, 11, 0.24, "strike")
    if m == "jump" and p["air"] and a == 10:
        return (2.88, 15, 0.41, "aerial")
    if m == "special" and a == sig["wind"]:
        return (sig["reach"], sig["damage"], 0.59, "signature")
    if m == "ultimate" and a == 15:
        return (3.65, 32, 1.04, "finish")
    if m == "combo":
        return {
            5: (2.63, 6, 0.025, "first"),
            13: (2.75, 7, 0.034, "second"),
            23: (2.96, 11, 0.53, "third"),
        }.get(a)


def step(players, controls):
    a, b = players
    # Shared hit-stop blends back to full speed. Only the server advances simulation time.
    if a["slow"] > 0:
        remaining = a["slow"]
        a["slow"] = b["slow"] = remaining - 1
        if remaining in (12, 11, 9, 8, 6, 4):
            return False
    pos = (a["x"], a["z"])
    advance(a, controls[0], (b["x"], b["z"]))
    advance(b, controls[1], pos)
    x, z = b["x"] - a["x"], b["z"] - a["z"]
    d = math.hypot(x, z)
    x, z = (x / d, z / d) if d else (1, 0)
    clash = (
        d <= 2.95
        and all(p["air"] and 7 <= p["age"] <= 10 for p in players)
        and max(a["age"], b["age"]) == 10
    )
    if clash:
        for p in players:
            p["air"] = False
            p["knock"] = 0.62
            p["recoil"] = 8
            charge(p, 14)
            emit(p, "clash")
    for p, q in ((a, b), (b, a)):
        hit = strike(p)
        if not hit:
            continue
        reach, damage, push, effect = hit
        if (
            d > reach
            or q["move"] == "dodge"
            or (q["move"] == "jump" and 3 <= q["age"] <= 15 and effect != "aerial")
        ):
            emit(p, "miss")
            continue
        block = q["move"] == "block"
        amount = damage + p["power"] - q["armor"]
        if p["boost"] == "power":
            amount *= 1.22
        if q["boost"] == "shield" or q["ward"]:
            amount *= 0.6
        if block:
            amount *= 0.2
            q["sp"] = max(0, q["sp"] - 9)
            q["blocks"] += 1
            charge(q, 13)
            push *= 0.24
            p["chain"] = 0
            emit(q, "guard")
        else:
            p["chain"] += 1
            p["window"] = 34
            p["best"] = max(p["best"], p["chain"])
            if effect != "finish":
                charge(p, 12 if effect in ("first", "second") else 21)
            charge(q, 7)
            if effect == "finish":
                a["slow"] = b["slow"] = 12
        amount = min(q["hp"], max(1, math.floor(amount + 0.5)))
        q["hp"] -= amount
        q["flash"] = 6
        q["recoil"] = 8
        q["knock"] = push
        p["damage"] += amount
        p["hits"] += 1
        emit(p, "blocked" if block else effect, amount)
        emit(q, "impact", amount)
    for p, sign in ((a, -1), (b, 1)):
        p["x"] += x * sign * p["knock"] * 0.34
        p["z"] += z * sign * p["knock"] * 0.34
        p["knock"] *= 0.66
        clamp(p)
    # Project both centers onto the circle and resolve wall contacts symmetrically.
    for _ in range(5):
        sep = (2.13 - math.hypot(a["x"] - b["x"], a["z"] - b["z"])) / 2
        if sep <= 0.0001:
            break
        for p, sign in ((a, -1), (b, 1)):
            p["x"] += x * sign * sep
            p["z"] += z * sign * sep
            clamp(p)
    return True
