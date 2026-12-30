import math
import pytest
from backend.combat import fighter, step, SIG, BOOST

IDLE = (0, 0, 0)


def pair(bird="r0"):
    a, b = [fighter(dict(bird=bird), i) for i in (0, 1)]
    a["x"] = -1.08
    b["x"] = 1.08
    return a, b


def frames(a, b, count, x=0, y=0):
    for _ in range(count):
        step([a, b], [(0, 0, x), (0, 0, y)])


@pytest.mark.parametrize("bird", list(SIG))
def test_signatures(bird):
    spec = SIG[bird]
    a, b = pair(bird)
    a["sp"] = spec["cost"] - 0.1
    frames(a, b, 1, 8)
    assert a["move"] == "idle"
    a["sp"] = 100
    frames(a, b, 1, 8)
    assert (
        a["move"] == "special"
        and a["sp"] == 100 - spec["cost"]
        and a["cd"][3] == spec["cd"]
    )
    frames(a, b, spec["wind"] - 1, 8)
    assert b["hp"] == 100
    frames(a, b, 1, 8)
    assert abs(b["hp"] - (100 - spec["damage"])) <= 1
    assert any(e["kind"] == "signature" for e in a["events"])
    frames(a, b, spec["cd"] - spec["wind"] - 1, 8)
    assert a["cd"][3] == 1 and a["hits"] == 1
    frames(a, b, 1, 8)
    assert a["cd"][3] == spec["cd"] and a["age"] == 0
    a, b = pair(bird)
    frames(a, b, spec["wind"] + 1, 8, 16)
    assert 0 < 100 - b["hp"] <= 5 and b["blocks"] == 1
    a, b = pair(bird)
    frames(a, b, 5, 8)
    frames(a, b, spec["wind"] - 4, 0, 2)
    assert b["hp"] == 100


def test_distinct_and_bounded():
    assert len(SIG) == 20
    for key in ("name", "style", "tone", "color"):
        assert len({v[key] for v in SIG.values()}) == 20
    assert all(26 <= s["cost"] <= 33 and 135 <= s["cd"] <= 174 for s in SIG.values())


def test_combo_timing_blocking_and_stale_chain():
    a, b = pair()
    frames(a, b, 6, 32)
    assert a["hits"] == 1
    frames(a, b, 8)
    assert a["hits"] == 2
    frames(a, b, 10)
    assert a["hits"] == 3 and a["meter"] == 45 and a["best"] == a["chain"] == 3
    frames(a, b, 34)
    assert a["chain"] == 0 and a["best"] == 3
    a, b = pair()
    frames(a, b, 6, 32)
    frames(a, b, 18, 0, 16)
    assert b["blocks"] == 2 and a["chain"] == 0
    a, b = pair()
    a["x"] = -4
    b["x"] = 4
    frames(a, b, 34, 32)
    assert not a["meter"] and not a["hits"]


@pytest.mark.parametrize("mode", range(4))
def test_boost_meter_timing_and_effect(mode):
    a, b = pair()
    mask = 64 + (mode << 11)
    a["meter"] = 34
    frames(a, b, 1, mask)
    assert not a["buff"]
    a["meter"] = 100
    a["sp"] = 36
    frames(a, b, 1, mask)
    assert (
        a["meter"] == 65
        and a["boost"] == BOOST[mode]
        and a["buff"] == 120
        and a["cd"][6] == 300
    )
    frames(a, b, 7)
    if mode == 0:
        z = a["z"]
        step([a, b], [(0, 1, 0), IDLE])
        assert a["z"] - z > a["speed"] / 30 * 1.29
    elif mode == 1:
        frames(a, b, 6, 1)
        assert b["hp"] <= 87
    elif mode == 2:
        frames(a, b, 6, 0, 1)
        assert 91 < a["hp"] < 100
    else:
        assert a["sp"] > 41
    frames(a, b, 120, mask)
    assert a["buff"] == 0 and not a["boost"] and a["cd"][6] > 0
    remaining = a["cd"][6]
    a["meter"] = 100
    frames(a, b, remaining - 1, mask)
    assert a["meter"] == 100
    frames(a, b, 1, mask)
    assert a["boost"] == BOOST[mode]


def test_divine_and_air():
    a, b = pair("r14")
    frames(a, b, 6, 8, 1)
    assert a["ward"] and 91 < a["hp"] < 100
    frames(a, b, 35)
    assert not a["ward"]
    a, b = pair()
    frames(a, b, 11, 3, 3)
    assert a["hp"] == b["hp"] == 100 and a["meter"] == b["meter"] == 14
    assert any(e["kind"] == "clash" for e in b["events"])
    a, b = pair()
    frames(a, b, 3, 2)
    frames(a, b, 8, 1)
    assert b["hp"] < 90 and a["air"]


def test_ultimate_and_shared_slow():
    a, b = pair()
    a["meter"] = 99
    frames(a, b, 1, 128)
    assert a["move"] == "idle"
    a["meter"] = 100
    frames(a, b, 16, 128)
    assert a["meter"] == 0 and a["slow"] == b["slow"] == 12
    assert b["hp"] < 70
    cd = a["cd"][7]
    skips = [not step([a, b], [IDLE, IDLE]) for _ in range(12)]
    assert sum(skips) == 6 and a["cd"][7] == cd - 6 and a["slow"] == b["slow"] == 0
    a["meter"] = 100
    frames(a, b, 30, 128)
    assert a["meter"] == 100
    a, b = pair()
    a["meter"] = 100
    frames(a, b, 10, 128)
    frames(a, b, 6, 0, 4)
    assert b["hp"] == 100 and not a["slow"]


def test_collision_under_pressure():
    a, b = pair()
    for _ in range(150):
        step([a, b], [(1, 0, 0), IDLE])
        assert (
            math.hypot(a["x"], a["z"]) <= 5.00001
            and math.hypot(b["x"], b["z"]) <= 5.00001
        )
        assert b["x"] - a["x"] >= 2.12
