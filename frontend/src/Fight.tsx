import {
  signature,
  boosts,
  hues,
  costs,
  price,
  cooldowns,
  duration,
} from "./combat";
function boostName(i: number, te: boolean) {
  return (
    te
      ? ["వేగం", "దాడి", "రక్షణ", "సత్తువ"]
      : ["Speed", "Power", "Shield", "Stamina"]
  )[i];
}
import {
  useLayoutEffect,
  useRef,
  useState,
  useEffect,
  useMemo,
  MutableRefObject,
} from "react";
import {
  Swords,
  ChevronsUp,
  Wind,
  Shield,
  Flame,
  Crown,
  Layers,
  Zap,
  Orbit,
  RefreshCw,
  Flag,
  ArrowUpLeft,
  ArrowUpRight,
  ChevronsUp as Air,
} from "lucide-react";
import { Scene } from "./Scene";
import { useHudSize } from "./HudEditor";
import { resolveHud, hudRectStyle, HUD_ACTIONS } from "./hudLayout";
import { tutorialSteps, TutorialProgress } from "./tutorial";
import {
  capture,
  highlights,
  slowFinish,
  finishDelay,
  ReplayFrame,
  Highlight,
} from "./replay";
import {
  Control,
  Options,
  Snapshot,
  actions,
  fx,
  soundEvent,
  ambience,
  playBattleVoice,
  stopBattleVoice,
  items,
  coins,
  neutral,
  Kit,
} from "./game";
export function names(kit: Kit, te: boolean) {
  return Object.values(kit)
    .map((id) => (te ? items[id].te : items[id].name))
    .join(" · ");
}
const remaining = (p: Snapshot["f"][0], i: number) =>
  i === 10 ? Math.max(p.cd[0], p.cd[1]) : p.cd[i];
const icons = [
  Swords,
  ChevronsUp,
  Wind,
  Flame,
  Shield,
  Layers,
  Zap,
  Orbit,
  ArrowUpLeft,
  ArrowUpRight,
  Air,
];
export const teActions = [
  "దాడి",
  "దూకు",
  "తప్పుకో",
  "ప్రత్యేకం",
  "రక్షణ",
  "కాంబో",
  "బూస్ట్",
  "అల్టిమేట్",
  "ఎడమ కాలు",
  "కుడి కాలు",
  "దూకి దాడి",
  "బూస్ట్ రకం",
];
export function keyName(code: string) {
  return code.replace(/^Key|^Digit/, "");
}
export function Fight({
  snap: s,
  opts: o,
  me,
  ctrl,
  leave,
  rematch,
  tutorial,
  tutorialSkip,
  tutorialRestart,
}: {
  snap: Snapshot;
  opts: Options;
  me: number;
  ctrl: MutableRefObject<Control>;
  leave: () => void;
  rematch: () => void;
  tutorial?: TutorialProgress;
  tutorialSkip?: () => void;
  tutorialRestart?: () => void;
}) {
  const t = (a: string, b: string) => (o.te ? b : a);
  const hudSpace = useRef<HTMLDivElement>(null);
  const hudSize = useHudSize(hudSpace);
  const hudRects = useMemo(() => o.touch && o.hudLayout ? resolveHud(o.hudLayout, hudSize) : null, [o.touch, o.hudLayout, hudSize]);
  const stick = useRef<HTMLSpanElement>(null!),
    [confirm, setConfirm] = useState(false);
  const replayBuffer = useRef<ReplayFrame[]>([]);
  const [replay, setReplay] = useState<Highlight[] | null>(null);
  const [clip, setClip] = useState(0);
  const [replayIndex, setReplayIndex] = useState(0);
  const finishSeen = useRef<string | null>(null);
  const finishPending = useRef(false);
  const [finishMode, setFinishMode] = useState(false);
  const stopReplay = () => {
    finishPending.current = false;
    setFinishMode(false);
    setReplay(null);
  };
  useLayoutEffect(() => {
    if (tutorial) return;
    capture(replayBuffer.current, s);
    if (!s.result || finishSeen.current === s.id) return;
    finishSeen.current = s.id;
    const finish = slowFinish(
      replayBuffer.current,
      o.reduce || matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
    if (finish) {
      finishPending.current = true;
      setFinishMode(true);
      setClip(0);
      setReplayIndex(0);
      setReplay([finish]);
    }
  }, [s, o.reduce]);
  useEffect(() => {
    if (!replay) return;
    const h = replay[clip];
    if (!h) {
      stopReplay();
      return;
    }
    const timer = window.setTimeout(
      () => {
        if (replayIndex + 1 < h.frames.length) setReplayIndex(replayIndex + 1);
        else if (clip + 1 < replay.length) {
          setClip(clip + 1);
          setReplayIndex(0);
        } else stopReplay();
      },
      finishMode ? finishDelay(h.frames, replayIndex) : 125,
    );
    return () => clearTimeout(timer);
  }, [replay, clip, replayIndex, finishMode]);
  const beginReplay = () => {
    const clips = highlights(replayBuffer.current);
    if (clips.length) {
      setClip(0);
      setReplayIndex(0);
      setReplay(clips);
    }
  };
  const f = s.f[me],
    r = s.result,
    won = r?.winner === me,
    draw = r?.winner === null;
  const ticks = Math.ceil(-s.frames / 30);
  const [mode, choose] = useState(0),
    modeRef = useRef(0);
  const [feedback, note] = useState(""),
    timer = useRef(0);
  const latest = useRef(f);
  latest.current = f;
  const played = useRef([0, 0]);
  const message = (text: string) => {
    clearTimeout(timer.current);
    note(text);
    timer.current = window.setTimeout(() => note(""), 860);
  };
  const cycle = () => {
    modeRef.current = (modeRef.current + 1) % 4;
    choose(modeRef.current);
    ctrl.current.mode = modeRef.current;
    message(boostName(modeRef.current, o.te) + " · 35%");
  };
  const press = (i: number) => {
    const p = latest.current;
    ctrl.current.mode = modeRef.current;

    if (remaining(p, i))
      message(
        (o.te ? teActions[i] : actions[i]) +
          " · " +
          (remaining(p, i) / 30).toFixed(1) +
          "s",
      );
    else if (price[i] > p.meter)
      message(
        t("Build power", "శక్తి సేకరించండి") +
          " · " +
          p.meter +
          "/" +
          price[i] +
          "%",
      );
    else if (costs(p)[i] > p.sp)
      message(t("Need stamina", "శక్తి కావాలి") + " · " + costs(p)[i] + " SP");
    else if (
      p.age < duration(p) &&
      !(p.move === "jump" && i === 0 && p.age <= 7)
    )
      message(
        t("Recovering", "కోలుకుంటోంది") +
          " · " +
          ((duration(p) - p.age) / 30).toFixed(1) +
          "s",
      );
    else {
      ctrl.current.tap = (ctrl.current.tap || 0) | (1 << i);
      return true;
    }
    return false;
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    for (const [index, p] of s.f.entries()) {
      for (const e of p.events) {
        if (e.id <= played.current[index]) continue;
        played.current[index] = e.id;

        if (e.life > 6) {
          soundEvent(o, e.kind, signature(p.bird).tone);

          if (
            s.state === "active" &&
            !s.pause &&
            !s.result &&
            [
              "strike",
              "leftHit",
              "rightHit",
              "aerial",
              "first",
              "second",
              "third",
              "signature",
              "clash",
            ].includes(e.kind)
          ) {
            playBattleVoice(o);
          }
        }
      }
    }
  }, [s.f[0].serial, s.f[1].serial]);

  useEffect(() => {
    if (s.state !== "active" || s.pause || s.result || o.mute) {
      stopBattleVoice();
    }
  }, [s.state, s.pause, s.result, o.mute]);

  useEffect(() => () => stopBattleVoice(), []);
  const recent = f.events
    .slice()
    .reverse()
    .find(
      (e) =>
        e.life > 4 &&
        [
          "clash",
          "special",
          "ultimate",
          "boost",
          "miss",
          "guard",
          "finish",
        ].includes(e.kind),
    );
  const spec = signature(f.bird);
  const callout = recent
    ? {
        color: recent.kind === "special" ? spec.accent : "#ffdb80",
        text: (
          {
            special: t(spec.name, spec.te),
            ultimate: t("Ultimate", "అల్టిమేట్"),
            boost: boostName(boosts.indexOf(f.boost), o.te),
            miss: t("Miss", "తప్పింది"),
            guard: t("Blocked", "రక్షణ"),
            clash: t("Aerial clash", "గాలిలో పోరు"),
            finish: t("Ultimate hit", "అల్టిమేట్ దెబ్బ"),
          } as Record<string, string>
        )[recent.kind],
      }
    : null;
  const audible = !s.pause && !r;
  useEffect(() => {
    if (audible) return ambience(o, s.arena ?? 0);
  }, [audible, s.arena, o.volume, o.mute]);
  const active = s.state === "active" && !confirm && !s.pause && !tutorial?.complete;

  useEffect(() => {
    if (ticks > 0 && ticks <= 3) fx(o, "count");
  }, [ticks]);
  const victoryRound = useRef<string | null>(null);

  useEffect(() => {
    if (!r || r.winner === null || finishPending.current) return;
    if (victoryRound.current === s.id) return;

    victoryRound.current = s.id;
    fx(o, r.winner === me ? "victory" : "cheer");
  }, [r?.winner, me, s.id, o, replay]);
  useLayoutEffect(() => {
    const down = new Set<string>();
    function release() {
      down.clear();
      ctrl.current = neutral();
      if (stick.current) stick.current.style.transform = "";
    }
    if (!active) {
      release();
      return;
    }
    function change(e: KeyboardEvent) {
      const k = e.code;
      if (
        ![
          ...o.keys,
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
          "ArrowUp",
          "ArrowDown",
          "ArrowRight",
          "ArrowLeft",
        ].includes(k)
      )
        return;
      e.preventDefault();
      if (k === o.keys[11]) {
        if (e.type === "keydown" && !e.repeat) cycle();
        return;
      }
      if (e.type === "keydown" && !e.repeat && o.keys.includes(k))
        if (!press(o.keys.indexOf(k))) return;
      if (e.type === "keydown" && e.repeat) return;
      if (e.type === "keydown") down.add(k);
      else down.delete(k);
      const on = (a: string, b: string) => Number(down.has(a) || down.has(b));
      ctrl.current = {
        tap: ctrl.current.tap,
        mode: modeRef.current,
        x: on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft"),
        z: on("KeyS", "ArrowDown") - on("KeyW", "ArrowUp"),
        buttons: o.keys.reduce((n, k, i) => n | (down.has(k) ? 1 << i : 0), 0),
      };
    }
    window.addEventListener("blur", release);
    window.addEventListener("keydown", change);
    window.addEventListener("keyup", change);
    return () => {
      release();
      window.removeEventListener("blur", release);
      window.removeEventListener("keydown", change);
      window.removeEventListener("keyup", change);
    };
  }, [active, o.keys]);
  useEffect(() => {
    if (!s.code) ctrl.current.paused = confirm;
    return () => {
      ctrl.current.paused = false;
    };
  }, [confirm, s.code, active]);
  function joystick(e: React.PointerEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    if (e.type === "pointerdown") el.setPointerCapture(e.pointerId);
    if (!el.hasPointerCapture(e.pointerId)) return;
    const rect = el.getBoundingClientRect(),
      x = e.clientX - rect.left - rect.width / 2,
      z = e.clientY - rect.top - rect.height / 2,
      n = Math.max(rect.width * 0.32, Math.hypot(x, z));
    ctrl.current.x = x / n;
    ctrl.current.z = z / n;
    stick.current.style.transform =
      "translate(" +
      (x / n) * rect.width * 0.31 +
      "px," +
      (z / n) * rect.width * 0.31 +
      "px)";
  }
  const delta = draw ? 0 : won ? s.stake : -s.stake;
  return (
    <main className={"match" + (tutorial ? " has-tutorial" : "")} data-venue-id={s.arena}>
      <div className="hud-space" ref={hudSpace} aria-hidden="true" />
      <Scene
        snap={replay?.[clip]?.frames[replayIndex]?.snap || s}
        opts={o}
        me={me}
      />
      {tutorial && !confirm && (
        <aside className={"tutorial-guide" + (tutorial.complete ? " is-complete" : "")} aria-label="Guided tutorial">
          <div className="tutorial-copy" aria-live="polite">
            <strong>{tutorial.complete
              ? (tutorial.skipped ? t("Tutorial finished · some steps skipped", "ట్యుటోరియల్ ముగిసింది") : t("Tutorial complete! ✓", "ట్యుటోరియల్ పూర్తయింది! ✓"))
              : (tutorial.success ? "✓ " : "") + (tutorial.index + 1) + "/" + tutorial.total + " · " + tutorialSteps[tutorial.index][o.te ? 2 : 0]}</strong>
            <span>{tutorial.complete
              ? t("Local practice only. No rank or reward changes.", "స్థానిక సాధన మాత్రమే. ర్యాంక్, బహుమతి మారదు.")
              : tutorialSteps[tutorial.index][o.te ? 3 : 1]}</span>
          </div>
          <div className="tutorial-actions">
            {!tutorial.complete && <button onClick={tutorialSkip}>{t("Skip step", "దాటవేయి")}</button>}
            <button onClick={tutorialRestart}>{t("Restart", "మళ్లీ")}</button>
            <button onClick={leave}>{tutorial.complete ? t("Done", "పూర్తి") : t("Exit", "వెళ్ళు")}</button>
          </div>
          <progress value={tutorial.complete ? tutorial.total : tutorial.index + Number(tutorial.success)} max={tutorial.total} />
        </aside>
      )}
      {replay && (
        <div
          className={
            finishMode ? "replay-banner slow-finish-banner" : "replay-banner"
          }
          role="status"
        >
          <b>
            {finishMode
              ? t("SLOW-MOTION FINISH · ½ SPEED", "స్లో మోషన్ ఫినిష్")
              : "REPLAY · " + replay[clip]?.label}
          </b>
          <button onClick={stopReplay}>
            {finishMode
              ? t("Skip finish", "దాటవేయి")
              : t("Skip replay", "రిప్లే ఆపు")}
          </button>
          <progress
            max={Math.max(1, replay[clip]?.frames.length - 1)}
            value={replayIndex}
          />
        </div>
      )}
      {replay && finishMode && (
        <div className="slow-finish-frame" aria-hidden="true" />
      )}
      {!r && (
        <>
          <div className="hud">
            {s.people.map((p, i) => {
              const g = s.f[i],
                bird = signature(g.bird),
                active = g.buff ? boosts.indexOf(g.boost) : -1;
              const isMe = i === me;
              return (
                <div
                  key={i}
                  className={"meter " + (isMe ? "mine" : "rival")}
                  data-fighter={g.bird}
                  data-move={g.move}
                >
                  <section className="playerName">
                    <b>
                      {p.name} {isMe ? t("• YOU", "• మీరు") : ""}
                    </b>
                    <span>{s.code ? p.lag + " ms" : items[g.bird].name}</span>
                  </section>
                  <div className="health">
                    <i style={{ width: g.hp + "%" }} />
                    <strong>{g.hp} HP</strong>
                  </div>
                  <div className="stamina">
                    <i style={{ width: g.sp + "%" }} />
                  </div>
                  <section className="powerline">
                    <em>{Math.floor(g.sp)} SP</em>
                    <span
                      className={"charge " + (g.meter >= 100 ? "charged" : "")}
                    >
                      <u style={{ width: g.meter + "%" }} />
                    </span>
                    <b>{g.meter}%</b>
                  </section>
                  <section className="badges">
                    <strong
                      style={{
                        color: o.contrast
                          ? "#fff"
                          : bird.style === "dash"
                            ? bird.accent
                            : bird.color,
                      }}
                    >
                      {o.te ? bird.te : bird.name}
                      {g.cd[3] ? " · " + Math.ceil(g.cd[3] / 30) + "s" : ""}
                    </strong>
                    {active >= 0 && (
                      <em style={{ color: hues[active] }}>
                        {boostName(active, o.te)} {(g.buff / 30).toFixed(1)}s
                      </em>
                    )}
                    {!!g.ward && (
                      <em>
                        {t("Ward", "రక్ష")} {(g.ward / 30).toFixed(1)}s
                      </em>
                    )}
                  </section>
                  {g.chain > 1 && (
                    <section className="streak" key={g.chain}>
                      {g.chain}× {t("Combo", "కాంబో")}
                    </section>
                  )}
                </div>
              );
            })}
            <strong className="timer">
              {tutorial ? t("GUIDE", "సాధన") : Math.min(60, Math.ceil((1800 - s.frames) / 30))}
            </strong>
          </div>
          {feedback && (
            <div role="status" className="feedback">
              {feedback}
            </div>
          )}
          {!feedback && callout && (
            <div className="feedback announce" style={{ color: callout.color }}>
              {callout.text}
            </div>
          )}
          {!o.dim && !!f.flash && (
            <div
              className="flash-edge"
              style={{ opacity: ((o.intensity / 100) * f.flash) / 6 }}
            />
          )}
          <button
            className="quit"
            aria-label="Leave"
            onClick={() => setConfirm(true)}
          >
            <Flag size={17} />
          </button>
        </>
      )}
      {s.state === "countdown" &&
        !s.pause &&
        (ticks > 3 ? (
          <div className="intro">
            {s.people.map((p, i) => (
              <div key={i}>
                <h2>{p.name}</h2>
                {names(p.kit, o.te)}
              </div>
            ))}
            <em>VS</em>
          </div>
        ) : (
          <div className="count" key={ticks}>
            {ticks}
          </div>
        ))}
      {active && (
        <div className={"controls " + (o.touch ? "touch" : "keyboard") + (hudRects ? " custom-hud" : "")}>
          <div className="pad">
            <button
              className="selector"
              aria-label="Boost type"
              data-hud-id="boost"
              onClick={cycle}
              style={{ color: hues[mode], ...hudRectStyle(hudRects?.boost) }}
            >
              {!o.touch && <kbd>{keyName(o.keys[11])}</kbd>}
              <RefreshCw size={14} /> {boostName(mode, o.te)}
            </button>
            {o.touch ? (
              <div
                className="joystick"
                data-hud-id="joystick"
                style={hudRectStyle(hudRects?.joystick)}
                onPointerDown={joystick}
                onPointerMove={joystick}
                onLostPointerCapture={() => {
                  ctrl.current.x = ctrl.current.z = 0;
                  stick.current.style.transform = "";
                }}
              >
                <span ref={stick} />
              </div>
            ) : (
              <small>WASD &nbsp; / &nbsp; ← ↑ ↓ →</small>
            )}
          </div>
          <div
            className={
              "actions" +
              (o.visibleActions.some((v) => !v) ? " custom-layout" : "")
            }
          >
            {icons.map((Icon, i) => {
              if (!o.visibleActions[i]) return null;
              const time = remaining(f, i),
                cost = costs(f)[i],
                power = price[i];
              const recovering =
                f.age < duration(f) &&
                !(i === 0 && f.move === "jump" && f.age <= 7);
              const waiting = cost > f.sp || power > f.meter;
              const unavailable = !!time || waiting || recovering;
              const fill = time ? time / cooldowns(f)[i] : 0;
              const title =
                i === 3
                  ? signature(f.bird).name
                  : i === 6
                    ? boostName(mode, o.te)
                    : actions[i];
              return (
                <button
                  key={i}
                  title={title}
                  className={
                    "act a" +
                    i +
                    (time ? " cooling" : "") +
                    (waiting ? " empty" : "") +
                    (!time && !waiting && power ? " primed" : "")
                  }
                  aria-label={actions[i]}
                  aria-disabled={unavailable}
                  data-input={i}
                  data-hud-id={HUD_ACTIONS[i]}
                  style={
                    {
                      ...hudRectStyle(hudRects?.[HUD_ACTIONS[i]]),
                      "--pct": fill * 360 + "deg",
                      "--tint":
                        i === 3
                          ? spec.style === "dash"
                            ? spec.accent
                            : spec.color
                          : i === 6
                            ? hues[mode]
                            : i === 7
                              ? "#ffcd5b"
                              : i === 0
                                ? "#ff8752"
                                : "#f7ead6",
                    } as React.CSSProperties & { "--pct": string; "--tint": string }
                  }
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    if (press(i)) ctrl.current.buttons |= 1 << i;
                  }}
                  onLostPointerCapture={() =>
                    (ctrl.current.buttons &= ~(1 << i))
                  }
                >
                  <div>
                    {time ? <b>{(time / 30).toFixed(1)}</b> : <Icon />}
                    {!o.touch && <kbd>{keyName(o.keys[i])}</kbd>}
                  </div>
                  <span>
                    {o.te
                      ? teActions[i]
                      : i >= 8
                        ? ["Left leg", "Right leg", "Jump atk"][i - 8]
                        : actions[i]}
                  </span>
                  {!o.touch && (
                    <em>
                      {power
                        ? power + "%"
                        : i === 4
                          ? t("Hold", "పట్టుకో")
                          : cost + " SP"}
                    </em>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {!!s.pause && !r && (
        <div className="notice">
          {t("Waiting for reconnect", "మళ్లీ కనెక్ట్ అవుతోంది")} · {s.pause}s
        </div>
      )}
      {confirm && !r && (
        <div className="veil">
          <div className="sheet">
            <h2>
              {s.code && s.state === "active"
                ? t("Forfeit this round?", "మ్యాచ్ వదిలేస్తారా?")
                : t("Leave the arena?", "బయటకు వెళ్లాలా?")}
            </h2>
            <button onClick={() => setConfirm(false)}>
              {t("Resume", "కొనసాగించు")}
            </button>{" "}
            <button onClick={leave}>{t("Leave", "వదిలేయి")}</button>
          </div>
        </div>
      )}
      {r && !replay && (
        <>
          {!draw && !o.reduce && (
            <div className="confetti">
              {Array.from({ length: 80 }, (_, i) => (
                <i
                  key={i}
                  style={{
                    left: ((i * 37) % 100) + "%",
                    background: ["#ffe897", "#ea462c", "#18d5c9", "#ffa232"][
                      i % 4
                    ],
                    animationDelay: ((i * 1.37) % 2) + "s",
                  }}
                />
              ))}
            </div>
          )}
          <div className="victory">
            {won && <Crown />}
            <h1>
              {draw
                ? t("Draw", "సమం")
                : won
                  ? t("Victory", "విజయం")
                  : t("Defeat", "ఓటమి")}
            </h1>
            <strong>
              {!draw && s.people[r.winner!].name} • {r.reason.toUpperCase()}
            </strong>
          </div>
          <div className="results">
            {s.code && (!s.mode || s.mode === "friendly") && (
              <div className="totals">
                <strong>
                  {t("Pool", "మొత్తం")} {coins(s.stake * 2)}
                </strong>
                <strong>
                  {t("Balance", "నిల్వ")} {coins(s.people[me].balance ?? 0)}
                </strong>
              </div>
            )}
            <div>
              {s.people.map((p, i) => (
                <span key={i}>
                  <b>{p.name}</b> · {s.f[i].hits} {t("hits", "దాడులు")} ·{" "}
                  {s.f[i].blocks} {t("blocks", "రక్షణలు")} · {s.f[i].damage}{" "}
                  {t("damage", "నష్టం")} · {s.f[i].best}× {t("best", "ఉత్తమం")}
                </span>
              ))}
            </div>
            <b className="gold">
              {s.mode === "ranked"
                ? `Ranked · ${(s.people[me].ratingDelta ?? 0) >= 0 ? "+" : ""}${s.people[me].ratingDelta ?? 0} RP · ${s.people[me].rating ?? 1000} RP`
                : s.mode === "tournament"
                  ? t("Tournament • View bracket", "టోర్నమెంట్")
                  : s.code
                    ? (delta > 0 ? "+" : "") +
                      coins(delta) +
                      t(" coins", " నాణేలు")
                    : t("Practice • Unranked", "సాధన")}
            </b>
            <div className="row">
              <button onClick={leave}>
                {s.mode === "tournament"
                  ? t("View bracket", "బ్రాకెట్ చూడండి")
                  : t("Return to lobby", "వెనక్కి")}
              </button>
              {replayBuffer.current.length > 1 && (
                <button onClick={beginReplay}>
                  {t("Replay highlights", "ముఖ్య ఘట్టాలు")}
                </button>
              )}
              {s.mode !== "tournament" && (
                <button
                  className="primary"
                  disabled={s.people[me].again}
                  onClick={rematch}
                >
                  {s.people[me].again
                    ? t("Waiting…", "వేచి ఉండండి")
                    : t("Rematch", "మళ్లీ ఆడు")}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
