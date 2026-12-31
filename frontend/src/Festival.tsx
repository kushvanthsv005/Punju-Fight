import { PageRegion } from "./PageRegion";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  Coins,
  Crown,
  LockKeyhole,
  Gift,
  Shuffle,
  RefreshCw,
  Timer,
  MapPin,
} from "lucide-react";
import { Panorama, retainArena } from "./Scene";
import { stages } from "./landscape";
import { Account, Options, Snapshot, request, coins, fx } from "./game";

const art = (i: number) =>
  (window as Window & { venueArt?: string[] }).venueArt?.[i] ||
  "/venue" + i + ".jpg";
type Vote = (kind: string, value?: number | boolean) => void;
export function ArenaPicker({
  opts: o,
  choice,
  select,
  room: s,
  me = 0,
  vote,
}: {
  opts: Options;
  choice: number;
  select: (n: number) => void;
  room?: Snapshot;
  me?: number;
  vote?: Vote;
}) {
  const [open, show] = useState(false),
    [view, look] = useState(choice);
  const t = (a: string, b: string) => (o.te ? b : a);
  const name = (id: number) => stages[id][Number(o.te)];
  const host = !!s && me === 0,
    guest = !!s && !host;
  const [loaded, setLoad] = useState(-1);
  useEffect(() => {
    look(choice);
    setLoad(-1);
  }, [choice, s?.id]);
  const stageKey = s?.id || "training";
  const [problem, warn] = useState(false);
  useEffect(() => {
    let alive = true;
    let release: (() => void) | undefined;
    warn(false);
    retainArena(choice)
      .then((unpin) => {
        if (!alive) return unpin();
        release = unpin;
        setLoad(choice);
      })
      .catch(() => {
        if (alive) warn(true);
      });
    return () => {
      alive = false;
      release?.();
    };
  }, [choice, stageKey]);
  const mine = s?.people[me];
  useEffect(() => {
    if (!s || mine?.loaded || loaded !== choice || !mine?.online) return;
    const send = () => vote?.("loaded", choice);
    send();
    const x = setInterval(send, 1100);
    return () => clearInterval(x);
  }, [s?.id, s?.version, choice, loaded, mine?.loaded, mine?.online]);
  const accept = () => {
    vote?.("accept", choice);
    show(false);
  };
  const propose = (i: number) => {
    select(i);
    show(false);
  };
  return (
    <>
      <div className="location">
        <button
          className="venueLink"
          aria-label="Arena selection"
          onClick={() => {
            look(choice);
            show(true);
          }}
          style={{
            backgroundImage:
              "linear-gradient(90deg,#120e18f5,transparent 105%), url(" +
              art(choice) +
              ")",
          }}
        >
          <span>
            <small>
              <MapPin size={13} /> {t("Arena selection", "బరి ఎంపిక")}
            </small>
            <b data-selected-arena={choice}>{name(choice)}</b>
          </span>
          <span className="tag">{t("View 3D", "3D చూడండి")}</span>
        </button>
        {problem && (
          <span role="alert">
            Arena failed to load. Reload or select another arena.
          </span>
        )}
        {s && (
          <div className="consent">
            <small>
              {s.accepted
                ? "✓ " + t("Arena accepted", "అంగీకరించారు")
                : guest
                  ? t("Host proposal", "ఆతిథ్య ఆటగాడి ఎంపిక")
                  : t("Awaiting guest approval", "అతిథి అంగీకారం కావాలి")}
            </small>
            {guest && !s.accepted && (
              <button
                data-action="accept"
                onClick={accept}
                disabled={!mine?.loaded}
              >
                {t("Accept arena", "బరిని అంగీకరించు")}
              </button>
            )}
          </div>
        )}
      </div>
      {open && (
        <div role="dialog" aria-label="Select arena" className="festivalVeil">
          <section className="chooser">
            <div className="row">
              <h2>{t("Select arena", "బరిని ఎంచుకోండి")}</h2>
              <button onClick={() => show(false)}>
                <ChevronLeft />
                {t("Back", "వెనక్కి")}
              </button>
            </div>
            <div className="pano">
              <Panorama id={view} opts={o} />
              <div>
                <small>
                  {stages[view][2]} · {t("Drag to look around", "తిప్పి చూడండి")}
                </small>
                <h3>{name(view)}</h3>
              </div>
            </div>
            <PageRegion className="sites" te={o.te}>
              {stages.map((_, i) => (
                <button
                  key={i}
                  className={i === view ? "focus" : ""}
                  data-venue={i}
                  onClick={() => look(i)}
                >
                  <img src={art(i)} alt="" loading="lazy" />
                  <b>{name(i)}</b>
                  {i === choice && <Check size={19} />}
                </button>
              ))}
            </PageRegion>
            <div className="row foot">
              {s && "mode" in s && s.mode === "tournament" ? (
                <small>
                  {t("Tournament arena is fixed", "టోర్నమెంట్ బరి నిర్ణయించబడింది")}
                </small>
              ) : guest ? (
                <>
                  <small>
                    {t("Proposed", "ప్రతిపాదన")} • {name(choice)}
                  </small>
                  <button
                    onClick={accept}
                    disabled={choice !== view || s?.accepted || !mine?.loaded}
                    className="primary"
                  >
                    {s?.accepted
                      ? t("Accepted", "అంగీకరించారు")
                      : t("Accept arena", "అంగీకరించు")}
                  </button>
                </>
              ) : (
                <>
                  <button onClick={() => propose(-1)}>
                    <Shuffle size={17} />
                    {t("Random arena", "యాదృచ్ఛికం")}
                  </button>
                  <button onClick={() => propose(view)} className="primary">
                    {host
                      ? t("Propose arena", "ప్రతిపాదించు")
                      : t("Choose arena", "ఎంచుకో")}
                  </button>
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

export function Offers({
  s,
  me,
  te,
  send,
}: {
  s: Snapshot;
  me: number;
  te: boolean;
  send: Vote;
}) {
  const [custom, set] = useState("");
  const p = s.people[me],
    other = s.people[1 - me];
  const value = Number(custom),
    valid =
      /^(0|[1-9]\d*)$/.test(custom) &&
      Number.isSafeInteger(value) &&
      value <= 2147483647;
  const enough = valid && value <= (p.balance ?? 0);
  const t = (a: string, b: string) => (te ? b : a);
  return (
    <div className="offers">
      <div className="switch stake">
        {[0, 500, 1000, 2500, 5000, 10000, 25000].map((n) => (
          <button
            key={n}
            disabled={n > (p.balance ?? 0)}
            onClick={() => send("stake", n)}
            className={p.stake === n ? "chosen" : ""}
          >
            {n ? coins(n) : t("Free", "ఉచితం")}
          </button>
        ))}
      </div>
      <form
        className="bid"
        onSubmit={(e) => {
          e.preventDefault();
          if (enough) send("stake", value);
        }}
      >
        <input
          aria-label="Custom stake"
          placeholder={t("Custom amount", "ఇతర మొత్తం")}
          inputMode="numeric"
          value={custom}
          onChange={(e) => set(e.target.value)}
          maxLength={10}
        />
        <button disabled={!enough}>{t("Set", "ఎంచుకో")}</button>
        <span className="pot">
          <small>{t("Prize pool", "బహుమతి")}</small>
          <b data-pool={other?.stake === p.stake ? 2 * p.stake : 0}>
            <Coins size={16} />{" "}
            {other?.stake === p.stake ? coins(p.stake * 2) : "—"}
          </b>
        </span>
      </form>
      {custom && !enough && (
        <small role="alert">
          {!valid
            ? t("Enter a whole number", "పూర్ణ సంఖ్య ఇవ్వండి")
            : t("Insufficient coins", "నాణేలు తక్కువ")}
        </small>
      )}
    </div>
  );
}

export function Rewards({
  u,
  o,
  apply,
  back,
}: {
  u: Account;
  o: Options;
  apply: (a: Account) => void;
  back: () => void;
}) {
  const [delay, setDelay] = useState(0),
    [claimed, mark] = useState(0),
    [busy, setBusy] = useState(false),
    [error, warn] = useState("");
  const info = u.daily;
  const t = (a: string, b: string) => (o.te ? b : a);
  const refresh = async () => {
    try {
      apply(await request("me"));
      warn("");
    } catch {
      warn(t("Refresh failed. Try again.", "మళ్లీ ప్రయత్నించండి"));
    }
  };
  const onReturn = useRef(refresh);
  onReturn.current = refresh;
  useEffect(() => {
    const update = () => {
      if (document.visibilityState === "visible") void onReturn.current();
    };
    update();
    window.addEventListener("focus", update);
    return () => window.removeEventListener("focus", update);
  }, []);
  useEffect(() => {
    const at = Date.now();
    const tick = () => {
      const d = Math.max(
        0,
        info.reset - info.serverTime - Math.floor((Date.now() - at) / 1000),
      );
      setDelay(d);
      if (!d) {
        clearInterval(h);
        mark(0);
        void onReturn.current();
      }
    };
    const h = setInterval(tick, 1000);
    tick();
    return () => clearInterval(h);
  }, [info.serverTime, info.reset]);
  const claim = async () => {
    if (busy || !info.available) return;
    setBusy(true);
    warn("");
    try {
      const r = await request("daily", {});
      apply(r.profile);
      mark(info.day);
      fx(o, "equip");
    } catch (e) {
      await refresh();
      warn((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const timer = [
    Math.floor(delay / 3600),
    Math.floor(delay / 60) % 60,
    delay % 60,
  ]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
  return (
    <section className="sheet rewards">
      <div className="row">
        <div className="eyebrow">
          <Gift size={19} />
          {t("Festival gifts", "సంక్రాంతి కానుకలు")}
        </div>
        <button onClick={back}>
          <ChevronLeft />
          {t("Home", "హోమ్")}
        </button>
      </div>
      <h2>{t("Daily rewards", "రోజువారీ బహుమతులు")}</h2>
      <div className="rewardNote">
        <span>
          <Coins size={17} /> 2,80,000 · {t("Seven claims", "ఏడు రోజులు")}
        </span>
        <span>
          <Timer size={17} />
          {info.available
            ? t("Resets in", "రీసెట్")
            : t("Next gift", "తదుపరి కానుక")}{" "}
          {timer} IST
        </span>
      </div>
      <div className="boxes">
        {Array.from({ length: 7 }, (_, i) => {
          const day = i + 1,
            today = day === info.day,
            done = day < info.day || (today && !info.available);
          const active = today && info.available;
          return (
            <div
              key={day}
              className={
                "giftbox " +
                (done ? "collected " : active ? "eligible " : "future ") +
                (day === claimed ? "opened" : "")
              }
              style={
                {
                  "--ribbon": [
                    "#ef7d51",
                    "#25c4c2",
                    "#7e79ff",
                    "#cb6eff",
                    "#fe7292",
                    "#59c38e",
                    "#ffad31",
                  ][i],
                } as React.CSSProperties
              }
            >
              <strong>
                {t("Day", "రోజు")} {day}
              </strong>
              <div className="prize">
                <div className="chest" />
                <div className="cover">
                  <i />
                  <i />
                </div>
                <div className="pop">{day === 7 ? <Crown /> : <Coins />}</div>
              </div>
              <b>
                <Coins size={16} />
                {coins(day * 10000)}
              </b>
              {day === 7 && <small>✦ {t("Festival Crown", "ఉత్సవ కిరీటం")}</small>}
              {active ? (
                <button className="primary" onClick={claim} disabled={busy}>
                  {t("Claim", "తీసుకో")}
                </button>
              ) : (
                <span>
                  {done ? <Check size={20} /> : <LockKeyhole size={15} />}
                  {done ? t("Claimed", "పొందారు") : t("Locked", "లాక్")}
                </span>
              )}
              {day === claimed && !o.reduce && (
                <div className="spray">
                  {Array.from({ length: 21 }, (_, j) => (
                    <i
                      key={j}
                      style={{
                        transform: "rotate(" + j * 137 + "deg)",
                        animationDelay: (j % 4) * 0.06 + "s",
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {claimed > 0 && (
        <div role="status" className="rewardFlash">
          +{coins(claimed * 10000)} {t("coins added", "నాణేలు జమయ్యాయి")}{" "}
          {claimed === 7 ? " + ✦ Festival Crown" : ""}
        </div>
      )}
      {error && (
        <div role="alert">
          {error}{" "}
          <button onClick={refresh}>
            <RefreshCw size={16} />
          </button>
        </div>
      )}
      <p>
        {t(
          "A missed day pauses your progress. Complete Day 7 to earn the Festival Crown badge. A new cycle starts the following day.",
          "రోజు తప్పినా ప్రగతి నిలుస్తుంది. ఏడో రోజున ఉత్సవ కిరీటం లభిస్తుంది. మరుసటి రోజు మళ్లీ మొదలు.",
        )}
      </p>
    </section>
  );
}
