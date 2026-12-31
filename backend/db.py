"""Transactional persistence. All mutating operations complete before a response."""

import json
import os
import time
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

root = Path(__file__).resolve().parent.parent
load_dotenv(root / ".env")
load_dotenv(root / "backend" / ".env")
KOLKATA = ZoneInfo("Asia/Kolkata")
MAX_STAKE = 2147483647
url = os.getenv("DATABASE_URL", "sqlite:///./punju.db").replace(
    "postgresql://", "postgresql+psycopg://", 1
)
engine = create_engine(url, pool_pre_ping=True)
sqlite = engine.dialect.name == "sqlite"
items = {
    it["id"]: it
    for it in json.loads(
        (root / "frontend/src/catalog.json").read_text(encoding="utf8")
    )
}


class RuleError(Exception):
    pass


def require(condition, msg="Invalid request"):
    if not condition:
        raise RuleError(msg)


def now():
    return int(time.time())


def new_id():
    return uuid.uuid4().hex


@contextmanager
def tx():
    with engine.connect() as con:
        if sqlite:
            con.exec_driver_sql("PRAGMA foreign_keys=ON")
            con.exec_driver_sql("BEGIN IMMEDIATE")

        def run(sql, **kw):
            return con.execute(text(sql), kw)

        yield run
        con.commit()


def init():
    with tx() as run:
        run("CREATE TABLE IF NOT EXISTS migrations(version TEXT PRIMARY KEY)")
        for f in sorted((root / "backend/migrations").glob("*.sql")):
            if run("SELECT 1 FROM migrations WHERE version=:v", v=f.stem).first():
                continue
            for statement in f.read_text(encoding="utf8").split(";"):
                if statement.strip():
                    run(statement)
            run("INSERT INTO migrations VALUES (:v)", v=f.stem)
        for it in items.values():
            run(
                """INSERT INTO catalog VALUES(:id,:slot,:price,:data) ON CONFLICT(id)
    DO UPDATE SET slot=excluded.slot,price=excluded.price,data=excluded.data""",
                id=it["id"],
                slot=it["slot"],
                price=it["price"],
                data=json.dumps(it),
            )
        run("DELETE FROM sessions WHERE expires<=:t", t=now())
        pending = run("SELECT id FROM matches WHERE state='locked'").scalars().all()
    for mid in pending:
        settle(mid, None, "restart", [], True)


def post(run, uid, event, amount):
    run("INSERT INTO ledger VALUES(:u,:e,:a,:t)", u=uid, e=event, a=amount, t=now())
    require(
        run(
            "UPDATE users SET balance=balance+:a WHERE id=:u AND balance+:a>=0",
            a=amount,
            u=uid,
        ).rowcount
        == 1,
        "Insufficient coins",
    )


def register(name, hashed):
    uid = new_id()
    try:
        with tx() as run:
            run(
                "INSERT INTO users(id,name,password_hash) VALUES(:u,:n,:h)",
                u=uid,
                n=name,
                h=hashed,
            )
            post(run, uid, "welcome", 100000)
    except IntegrityError:
        raise RuleError("Username taken")
    return uid


def rowlock(run, u):
    return (
        run("SELECT * FROM users WHERE id=:u" + ("" if sqlite else " FOR UPDATE"), u=u)
        .mappings()
        .one()
    )


def buy(uid, item):
    require(item in items, "Unknown item")
    with tx() as run:
        rowlock(run, uid)
        count = run(
            "INSERT INTO ownership VALUES(:u,:i) ON CONFLICT(uid,item) DO NOTHING",
            u=uid,
            i=item,
        ).rowcount
        if count:
            post(run, uid, "buy:" + item, -items[item]["price"])
    return bool(count)


def equip(uid, item):
    require(item in items, "Unknown item")
    with tx() as run:
        kit = json.loads(rowlock(run, uid)["loadout"])
        require(
            run(
                "SELECT 1 FROM ownership WHERE uid=:u AND item=:i", u=uid, i=item
            ).first(),
            "Purchase first",
        )
        slot = items[item]["slot"]
        if slot != "bird" and kit.get(slot) == item:
            del kit[slot]
        else:
            kit[slot] = item
        run("UPDATE users SET loadout=:l WHERE id=:u", l=json.dumps(kit), u=uid)
    return kit


def profile(uid):
    with tx() as run:
        p = dict(
            run(
                "SELECT name,balance,wins,losses,draws,loadout,rating,ranked_games,ranked_wins,ranked_losses,ranked_draws,tournament_wins FROM users WHERE id=:u",
                u=uid,
            )
            .mappings()
            .one()
        )
        p["loadout"] = json.loads(p["loadout"])
        p["tier"] = tier(p["rating"])
        p["owned"] = (
            run("SELECT item FROM ownership WHERE uid=:u", u=uid).scalars().all()
        )
        p["daily"] = reward_view(run, uid, now())
        p["ledger"] = [
            dict(row)
            for row in run(
                "SELECT event,amount,created FROM ledger WHERE uid=:u ORDER BY created DESC,event DESC LIMIT 50",
                u=uid,
            ).mappings()
        ]
        p["history"] = []
        for h in run(
            """SELECT m.*,u.name AS rival FROM matches m JOIN users u ON u.id=CASE WHEN a=:u THEN b ELSE a END
    WHERE (a=:u OR b=:u) AND state <> 'locked' ORDER BY created DESC LIMIT 30""",
            u=uid,
        ).mappings():
            result = (
                "Void"
                if h["state"] == "cancelled"
                else "Draw"
                if not h["winner"]
                else "Win"
                if h["winner"] == uid
                else "Loss"
            )
            p["history"].append(
                dict(
                    id=h["id"],
                    rival=h["rival"],
                    arena=h["arena"],
                    mode=h["mode"],
                    pool=h["stake"] * 2,
                    result=result,
                    delta=h["stake"] * ({"Win": 1, "Loss": -1}.get(result, 0)),
                    reason=h["reason"],
                    created=h["created"],
                    stats=json.loads(h["stats"]),
                )
            )
        p["rank"] = (
            1
            + run(
                "SELECT count(*) FROM users WHERE wins>:w OR (wins=:w AND losses<:l)",
                w=p["wins"],
                l=p["losses"],
            ).scalar()
        )
        return p


def lock(mid, uids, stake, arena=0, mode="friendly"):
    require(
        len(uids) == len(set(uids)) == 2
        and type(stake) is int
        and 0 <= stake <= MAX_STAKE
        and type(arena) is int
        and 0 <= arena < 8
        and mode in ("friendly", "ranked", "tournament")
        and (mode == "friendly" or stake == 0)
    )
    with tx() as run:
        run(
            "INSERT INTO matches(id,a,b,stake,state,created,arena,mode) VALUES(:m,:a,:b,:s,'locked',:t,:arena,:mode)",
            m=mid,
            a=uids[0],
            b=uids[1],
            s=stake,
            arena=arena,
            mode=mode,
            t=now(),
        )
        for uid in sorted(uids):
            post(run, uid, "lock:" + mid, -stake)


def settle(mid, winner, reason, stats, cancel=False):
    with tx() as run:
        match = (
            run(
                "SELECT * FROM matches WHERE id=:m" + ("" if sqlite else " FOR UPDATE"),
                m=mid,
            )
            .mappings()
            .one()
        )
        if match["state"] != "locked":
            return False
        players = [match["a"], match["b"]]
        require(winner is None or (winner in players and not cancel))
        run(
            """UPDATE matches SET state=:s,winner=:w,reason=:r,stats=:p WHERE id=:m""",
            s="cancelled" if cancel else "completed",
            w=winner,
            r=reason,
            p=json.dumps(stats),
            m=mid,
        )
        for uid in sorted(players):
            post(
                run,
                uid,
                "settle:" + mid,
                match["stake"] * (1 if not winner else 2 if uid == winner else 0),
            )
            if not cancel:
                field = (
                    "draws" if winner is None else "wins" if winner == uid else "losses"
                )
                run(f"UPDATE users SET {field}={field}+1 WHERE id=:u", u=uid)
        if not cancel and match["mode"] == "ranked":
            ratings = {uid: rowlock(run, uid)["rating"] for uid in sorted(players)}
            for uid, rival in (players, players[::-1]):
                score = 0.5 if winner is None else float(uid == winner)
                expected = 1 / (1 + 10 ** (max(-4000, min(4000, ratings[rival] - ratings[uid])) / 400))
                delta = round(32 * (score - expected))
                field = "ranked_draws" if winner is None else "ranked_wins" if uid == winner else "ranked_losses"
                run(f"UPDATE users SET rating=CASE WHEN rating+:d<100 THEN 100 ELSE rating+:d END, ranked_games=ranked_games+1, {field}={field}+1 WHERE id=:u", u=uid, d=delta)
    return True


def tier(rating):
    return "Diamond" if rating >= 1500 else "Gold" if rating >= 1300 else "Silver" if rating >= 1100 else "Bronze"


def ranked_leaders():
    with tx() as run:
        return [
            {**dict(row), "tier": tier(row["rating"])}
            for row in run("""SELECT name,rating,ranked_games,ranked_wins AS wins,
            ranked_losses AS losses,ranked_draws AS draws,
            rank() OVER (ORDER BY rating DESC,ranked_wins DESC) AS rank
            FROM users WHERE ranked_games>0
            ORDER BY rating DESC,ranked_wins DESC,name LIMIT 50""").mappings()
        ]


def tournament_award(tournament_id, uid):
    """One trophy each tournament; at most one 10,000-coin bonus per IST day."""
    today = datetime.fromtimestamp(now(), KOLKATA).date().isoformat()
    with tx() as run:
        rowlock(run, uid)
        existing = run("SELECT reward FROM tournament_champions WHERE id=:i", i=tournament_id).first()
        if existing is not None:
            return existing.reward
        amount = 0 if run("SELECT 1 FROM tournament_champions WHERE uid=:u AND local_date=:d AND reward>0", u=uid, d=today).first() else 10000
        run("INSERT INTO tournament_champions VALUES(:i,:u,:d,:a)", i=tournament_id, u=uid, d=today, a=amount)
        run("UPDATE users SET tournament_wins=tournament_wins+1 WHERE id=:u", u=uid)
        if amount:
            post(run, uid, "champion:" + tournament_id, amount)
        return amount


# The ordered claim log is also the progress record. Skipped calendar days do not advance it.
def reward_view(run, uid, stamp):
    local = datetime.fromtimestamp(stamp, KOLKATA)
    today = local.date()
    previous = run(
        "SELECT local_date,claim_no FROM daily_claims WHERE uid=:u ORDER BY claim_no DESC LIMIT 1",
        u=uid,
    ).first()
    n = previous.claim_no if previous else 0
    available = not previous or previous.local_date < today.isoformat()
    day = (n if available else n - 1) % 7 + 1
    reset = datetime.combine(
        today + timedelta(days=1), datetime.min.time(), tzinfo=KOLKATA
    )
    return dict(
        day=day,
        claimed=n,
        available=available,
        badge=n >= 7,
        serverTime=stamp,
        reset=int(reset.timestamp()),
        date=today.isoformat(),
    )


def claim(uid):
    with tx() as run:
        rowlock(run, uid)
        status = reward_view(run, uid, now())
        require(status["available"], "Already claimed today")
        amount = status["day"] * 10000
        run(
            """INSERT INTO daily_claims(uid,local_date,claim_no,day_no,amount,created)
            VALUES(:u,:d,:n,:k,:a,:t)""",
            u=uid,
            d=status["date"],
            n=status["claimed"] + 1,
            k=status["day"],
            a=amount,
            t=status["serverTime"],
        )
        post(run, uid, "daily:" + status["date"], amount)
    return amount


def balance(uid):
    with tx() as run:
        return run("SELECT balance FROM users WHERE id=:u", u=uid).scalar_one()
