/// <reference types="vite/client" />
import { useState, useEffect, useRef, FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  ShoppingBag,
  Shield,
  Swords,
  Trophy,
  Settings,
  BookOpen,
  Backpack,
  Volume2,
  VolumeX,
  ArrowRight,
  Copy,
  Coins,
  Users,
  ChevronRight,
  ChevronLeft,
  Rotate3D,
  Check,
  LockKeyhole,
  UserRound,
  Globe2,
  Flame,
  Feather,
  Medal,
  LogOut,
  Eye,
} from "lucide-react";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-700.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "@fontsource/noto-sans-telugu/telugu-600.css";
import "./style.css";
import "./arena.css";
import "./festival.css";
import "./competition.css";
import "./startup.css";
import "./spectator.css";
import "./mobile-landscape.css";
import "./mobile-pages.css";
import { PageRegion } from "./PageRegion";
import { Spectator, WatchEntry } from "./Spectator";
import { LoadingScreen, LandscapePrompt } from "./Startup";
import { Tournament, TournamentPanel } from "./Tournament";
import { ArenaPicker, Offers, Rewards } from "./Festival";
import { stages } from "./landscape";
import { warm } from "./Scene";
import { Gift, Crown } from "lucide-react";
import { gearBonus, GearBonus, signature } from "./combat";
import {
  actions,
  Account,
  coins,
  defaults,
  fx,
  items,
  Kit,
  Leader,
  neutral,
  Options,
  request,
  roster,
  Snapshot,
  sample,
  unlock,
  volume,
} from "./game";
import { Scene } from "./Scene";
import { Practice } from "./practice";
import { Tutorial, TutorialProgress } from "./tutorial";
import "./tutorial.css";
import { HudEditor } from "./HudEditor";
import { sanitizeHudLayout } from "./hudLayout";
import { Fight, teActions, keyName, names } from "./Fight";

const standalone = document.documentElement.dataset.solo === "true";
const portraits = (window as Window & { portraits?: Record<string, string> })
  .portraits;
const pages = [
  ["Home", "హోమ్", House],
  ["Shop", "అంగడి", ShoppingBag],
  ["Gear", "సామగ్రి", Shield],
  ["Inventory", "సేకరణ", Backpack],
  ["Online", "ఆన్‌లైన్", Users],
  ["Ranks", "ర్యాంకులు", Trophy],
  ["Profile", "ప్రొఫైల్", UserRound],
  ["Settings", "సెట్టింగ్స్", Settings],
  ["Help", "సహాయం", BookOpen],
  ["Practice", "సాధన", Swords],
] as const;
const labels: Record<string, string[]> = {
  bird: ["Roosters", "పుంజులు"],
  blade: ["Blades", "కత్తులు"],
  guard: ["Guards", "కవచాలు"],
  skin: ["Skins", "రంగులు"],
};
function getOptions(): Options {
  try {
    const old = JSON.parse(localStorage.getItem("pf-options") || "{}");
    const keys: string[] = [];
    for (let i = 0; i < defaults.keys.length; i++) {
      const candidate =
        (old.keys?.length === 9
          ? i === 11
            ? old.keys[8]
            : i < 8
              ? old.keys[i]
              : undefined
          : old.keys?.[i]) || defaults.keys[i];
      keys.push(
        !keys.includes(candidate)
          ? candidate
          : [
            "KeyQ",
            "KeyE",
            "KeyR",
            "KeyT",
            "KeyY",
            "KeyP",
            "KeyF",
            "KeyG",
            "KeyH",
            ...defaults.keys,
          ].find((key) => !keys.includes(key))!,
      );
    }
    const visibleActions = defaults.visibleActions.map(
      (_, i) => old.visibleActions?.[i] !== false,
    );
    if (!visibleActions.some(Boolean)) visibleActions[0] = true;
    return { ...defaults, ...old, keys, visibleActions, hudLayout: sanitizeHudLayout(old.hudLayout) };
  } catch {
    return defaults;
  }
}
const cost = (n: number) => (
  <span className="money">
    <Coins size={18} />
    {coins(n)}
  </span>
);
const brand = (
  <div className="brand">
    <img src="/mark.svg" alt="" />
    PUNJU<span>FIGHT</span>
  </div>
);
function App() {
  const [o, option] = useState(getOptions),
    [user, setUser] = useState<Account | null>(null),
    [screen, go] = useState(standalone ? 9 : 0);
  const [starting, start] = useState(!standalone),
    [signup, sign] = useState(true),
    [busy, setBusy] = useState(false),
    [message, notify] = useState("");
  const [choice, pick] = useState("r0"),
    [filter, filterBy] = useState("bird"),
    [leaders, rank] = useState<Leader[]>([]),
    [binding, bind] = useState(-1);
  const [code, room] = useState(""),
    [snap, setSnap] = useState<Snapshot | null>(null),
    [link, connect] = useState(""),
    [level, difficulty] = useState(1),
    [solo, play] = useState(false),
    [rerun, again] = useState(0);
  const [tutorialMode, setTutorialMode] = useState(false);
  const [tutorialProgress, setTutorialProgress] = useState<TutorialProgress | null>(null);
  const [tutorialDone, setTutorialDone] = useState(() => {
    try { return localStorage.getItem("pf-tutorial-v1") === "complete"; } catch { return false; }
  });
  const lesson = useRef<Tutorial | null>(null);
  const [hudEditing, setHudEditing] = useState(false);
  const [watchCode, setWatchCode] = useState("");
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [tournamentCode, setTournamentCode] = useState("");
  const [rankedOnly, setRankedOnly] = useState(true);
  const [onlineMode, setOnlineMode] = useState("");
  const [arena, chooseArena] = useState(0);
  const [trainingBird, chooseTraining] = useState("r0");
  useEffect(() => { if (code || tournamentCode || watchCode || solo) setHudEditing(false); }, [code, tournamentCode, watchCode, solo]);
  const ctrl = useRef(neutral()),
    socket = useRef<WebSocket | null>(null),
    current = useRef<Snapshot | null>(null);
  const t = (a: string, b: string) => (o.te ? b : a);
  const itemName = (id: string) => (o.te ? items[id].te : items[id].name);
  const set = (patch: Partial<Options>) => option({ ...o, ...patch });
  const navigate = (n: number) => {
    if (n === 4) setOnlineMode("");
    if (n === 1 || n === 2 || n === 3) {
      const slot = n === 2 ? "blade" : "bird";
      filterBy(slot);
      pick(
        n === 3
          ? user?.loadout.bird || user?.owned[0] || "r0"
          : n === 2
            ? "g0"
            : user?.loadout.bird || "r0",
      );
    }
    go(n);
    bind(-1);
  };
  const apply = (p: Account) => {
    setUser(p);
    if (p.tournament) {
      setTournamentCode(p.tournament);
      go(4);
    }
    if (p.room) {
      room(p.room);
      go(4);
    }
  };
  const refresh = () =>
    request("me")
      .then(setUser)
      .catch(() => { });
  const attempt = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (standalone) return;
    const controller = new AbortController();
    let alive = true;
    const openedAt = performance.now();
    let revealTimer = 0;
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    fetch("/api/me", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const profile: Account = await response.json();
        if (alive) apply(profile);
      })
      .catch(() => { })
      .finally(() => {
        clearTimeout(timeout);
        if (!alive) return;
        const remaining = 2000 - (performance.now() - openedAt);
        if (remaining > 0) {
          revealTimer = window.setTimeout(() => {
            if (alive) start(false);
          }, remaining);
        } else {
          start(false);
        }
      });
    return () => {
      alive = false;
      clearTimeout(timeout);
      clearTimeout(revealTimer);
      controller.abort();
    };
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("pf-options", JSON.stringify(o));
    } catch { }
    volume(o);
    document.documentElement.lang = o.te ? "te" : "en";
  }, [o]);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => notify(""), 3700);
    return () => clearTimeout(id);
  }, [message]);
  useEffect(() => {
    if (screen !== 5) return;
    let alive = true;
    rank([]);
    request(rankedOnly ? "ranked-leaders" : "leaders")
      .then((data) => {
        if (alive) rank(data);
      })
      .catch((e) => {
        if (alive) notify(e.message);
      });
    return () => {
      alive = false;
    };
  }, [screen, rankedOnly]);
  useEffect(() => {
    if (binding < 0) return;
    function key(e: KeyboardEvent) {
      e.preventDefault();
      bind(-1);
      if (e.code === "Escape") return;
      if (
        !/^(Key[A-Z]|Space|Digit[0-9])$/.test(e.code) ||
        ["KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code) ||
        o.keys.includes(e.code)
      ) {
        notify(t("Use an unused letter, digit or space", "వేరే కీ ఎంచుకోండి"));
        return;
      }
      const keys = [...o.keys];
      keys[binding] = e.code;
      set({ keys });
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [binding]);
  const applyTournament = (data: Tournament) => {
    setTournament(data);
    setTournamentCode(data.code);
    go(4);
  };
  useEffect(() => {
    if (!tournamentCode || !user) return;
    let alive = true;
    let failures = 0;
    const poll = async () => {
      try {
        const data: Tournament = await request("tournaments/" + tournamentCode);
        if (!alive) return;
        failures = 0;
        setTournament(data);
      } catch (e) {
        if (alive && ++failures === 3) {
          notify((e as Error).message);
          setTournament(null);
          setTournamentCode("");
        }
      }
    };
    void poll();
    const id = window.setInterval(poll, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [tournamentCode, user?.name]);
  const closeTournament = () => {
    if (!tournament) return;
    void attempt(async () => {
      if (tournament.state === "waiting")
        await request("tournament-leave", { code: tournament.code });
      setTournament(null);
      setTournamentCode("");
      void refresh();
    });
  };
  const send = (type: string, value?: number | boolean, expected?: Pick<Snapshot, "id" | "version">) => {
    const s = expected ?? current.current,
      ws = socket.current;
    if (ws?.readyState === 1 && s)
      ws.send(JSON.stringify({ type, value, id: s.id, version: s.version }));
    else notify(t("Reconnecting…", "మళ్లీ కనెక్ట్ అవుతోంది"));
  };
  function clearRoom() {
    room("");
    setSnap(null);
    current.current = null;
    connect("");
    go(4);
    void refresh();
    if (tournamentCode)
      request("tournaments/" + tournamentCode)
        .then(setTournament)
        .catch(() => { });
  }
  useEffect(() => {
    if (!code) return;
    let cancelled = false,
      retry = 0,
      attempts = 0,
      seq = 0;
    async function open() {
      const wsRoot = (
        import.meta.env.VITE_WS_URL ||
        (location.hostname === "frontend-kushvanth.vercel.app"
          ? "wss://punju-fight.ethiodeploy.app"
          : (location.protocol === "https:" ? "wss://" : "ws://") +
          location.host)
      ).replace(/\/+$/, "");
      const remote = new URL(wsRoot).host !== location.host;
      let w: WebSocket;
      try {
        const protocols = remote
          ? ["punju", "pf." + (await request("ws-ticket", { code })).ticket]
          : [];
        if (cancelled) return;
        w = new WebSocket(wsRoot + "/ws/" + code, protocols);
      } catch (e) {
        if (cancelled) return;
        if (++attempts > 12) {
          notify((e as Error).message);
          clearRoom();
          return;
        }
        connect("Reconnecting…");
        retry = window.setTimeout(open, 1250);
        return;
      }
      socket.current = w;
      connect(attempts ? "Reconnecting…" : "Connecting…");
      w.onmessage = (e) => {
        if (cancelled) return;
        const m = JSON.parse(e.data);
        if (m.type === "ping") {
          w.send(JSON.stringify({ type: "pong", nonce: m.nonce }));
          return;
        }
        if (m.type === "error") {
          notify(m.detail);
          return;
        }
        const s = m as Snapshot;
        attempts = 0;
        connect("");
        if (s.state === "cancelled") {
          notify(
            t(
              "Room closed. Any locked coins were refunded.",
              "గది మూసివేశారు. నాణేలు తిరిగి ఇచ్చాము.",
            ),
          );
          clearRoom();
          return;
        }
        if (current.current?.state !== s.state) {
          if (["active", "completed", "countdown"].includes(s.state))
            void refresh();
          if (s.state === "ready" && current.current?.state === "completed")
            go(4);
        }
        current.current = s;
        setSnap(s);
      };
      w.onclose = (e) => {
        if (cancelled) return;
        if (e.code === 4001 || ++attempts > 12) {
          notify("Connection closed. Reload to rejoin or check your history.");
          clearRoom();
          return;
        }
        connect("Reconnecting…");
        retry = window.setTimeout(open, 1200);
      };
    }
    open();
    const interval = setInterval(() => {
      const w = socket.current,
        s = current.current;
      if (
        w?.readyState === 1 &&
        s?.state === "active" &&
        !s.pause &&
        w.bufferedAmount < 4096
      )
        w.send(
          JSON.stringify({
            type: "input",
            id: s.id,
            ...sample(ctrl.current),
            seq: ++seq,
          }),
        );
    }, 40);
    return () => {
      cancelled = true;
      clearInterval(interval);
      clearTimeout(retry);
      socket.current?.close();
      socket.current = null;
    };
  }, [code]);
  useEffect(() => {
    if (!solo) return;
    const kit = user?.loadout.bird ? user.loadout : { bird: trainingBird };
    const ai = tutorialMode
      ? new Tutorial(user?.name || "Guest", kit, arena)
      : new Practice(user?.name || "Guest", kit, level, arena);
    lesson.current = ai instanceof Tutorial ? ai : null;
    if (ai instanceof Tutorial) {
      setTutorialProgress(ai.progress());
      setSnap(ai.state);
    }
    let prev = performance.now(),
      pending = 0;
    const step = () => {
      const now = performance.now();
      if (ctrl.current.paused) {
        prev = now;
        return;
      }
      pending += Math.min(1000, now - prev) * 0.03;
      prev = now;
      if (pending < 1) return;
      let next = ai.state;
      while (pending >= 1 && !ai.state.result) {
        pending -= 1;
        next = ai.tick(sample(ctrl.current));
      }
      setSnap(next);
      if (ai instanceof Tutorial) {
        const p = ai.progress();
        setTutorialProgress(old => old && old.index === p.index && old.success === p.success && old.skipped === p.skipped && old.complete === p.complete ? old : p);
        if (p.complete) {
          if (!p.skipped) {
            try { localStorage.setItem("pf-tutorial-v1", "complete"); } catch {}
            setTutorialDone(true);
          }
          clearInterval(timer);
        }
      }
      if (ai.state.result) clearInterval(timer);
    };
    const timer = setInterval(step, 1000 / 30);
    return () => {
      clearInterval(timer);
      if (lesson.current === ai) lesson.current = null;
    };
  }, [solo, rerun, tutorialMode]);
  function stopSolo() {
    play(false);
    setTutorialMode(false);
    setTutorialProgress(null);
    lesson.current = null;
    setSnap(null);
    go(9);
  }
  function startTutorial() {
    if (code || tournamentCode) {
      notify(t("Leave the online room or tournament before starting the tutorial.", "ట్యుటోరియల్ ముందు ఆన్‌లైన్ గది లేదా టోర్నమెంట్ వదలండి."));
      return;
    }
    void attempt(async () => {
      await warm(arena);
      ctrl.current = neutral();
      setTutorialProgress(null);
      setTutorialMode(true);
      play(true);
    });
  }
  function restartTutorial() {
    ctrl.current = neutral();
    setTutorialProgress(null);
    setSnap(null);
    again(rerun + 1);
  }
  const auth = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const c = Object.fromEntries(new FormData(e.currentTarget));
    await attempt(async () => {
      const p = await request(signup ? "register" : "login", c);
      apply(p.room ? p : await request("me"));
      if (signup) fx(o, "equip");
    });
  };
  const opts = (
    <>
      <button title="English / తెలుగు" onClick={() => set({ te: !o.te })}>
        <Globe2 />
        {t("తెలుగు", "EN")}
      </button>
      <button aria-label="Mute" onClick={() => set({ mute: !o.mute })}>
        {o.mute ? <VolumeX /> : <Volume2 />}
      </button>
    </>
  );
  const me = Math.max(
    0,
    snap?.people.findIndex((p) => p.name === user?.name) ?? 0,
  );
  const active =
    snap && ["active", "completed", "countdown"].includes(snap.state);
  const screenName = (i: number) => pages[i][o.te ? 1 : 0];
  const navButton = (i: number) => {
    const Icon = pages[i][2];
    return (
      <button
        key={i}
        aria-label={pages[i][0]}
        className={screen === i ? "selected" : ""}
        onClick={() => navigate(i)}
      >
        <Icon />
        <span>{screenName(i)}</span>
      </button>
    );
  };
  function welcome() {
    return (
      <main className="welcome">
        <div className="welcomeTop">
          {brand}
          <div className="row">{opts}</div>
        </div>
        <div className="wordmark">
          <small>✦ &nbsp; సంక్రాంతి &nbsp; ✦</small>
          <h1>
            PUNJU <span>FIGHT</span>
          </h1>
          <strong>పుంజు ఫైట్</strong>
        </div>
        <section className="auth">
          <div className="eyebrow">
            <span /> {t("ANDHRA PRADESH • SANKRANTI", "ఆంధ్రప్రదేశ్ • సంక్రాంతి")}
          </div>
          <h2>
            {signup
              ? t("Enter the arena", "బరిలోకి దిగండి")
              : t("Welcome back", "తిరిగి స్వాగతం")}
          </h2>
          <div className="switch">
            <button
              className={signup ? "chosen" : ""}
              onClick={() => sign(true)}
            >
              {t("Register", "నమోదు")}
            </button>
            <button
              className={!signup ? "chosen" : ""}
              onClick={() => sign(false)}
            >
              {t("Log in", "లాగిన్")}
            </button>
          </div>
          <form onSubmit={auth}>
            <label>
              {t("Username", "పేరు")}
              <div className="input">
                <UserRound />
                <input
                  required
                  name="name"
                  placeholder="3–18 letters, numbers or _"
                  autoComplete="username"
                  pattern="[A-Za-z0-9_]{3,18}"
                />
              </div>
            </label>
            <label>
              {t("Password", "పాస్‌వర్డ్")}
              <div className="input">
                <LockKeyhole />
                <input
                  required
                  type="password"
                  name="password"
                  placeholder={t("At least 8 characters", "కనీసం 8 అక్షరాలు")}
                  minLength={8}
                  maxLength={128}
                  autoComplete={signup ? "new-password" : "current-password"}
                />
              </div>
            </label>
            {signup && (
              <div className="bonus">
                {cost(100000)} {t("welcome coins", "స్వాగత నాణేలు")}
              </div>
            )}
            <button disabled={busy} className="primary wide">
              {signup ? t("Create account", "ఖాతా తెరవండి") : t("Log in", "లాగిన్")}
              <ArrowRight />
            </button>
          </form>
          <button className="plain wide" onClick={() => go(9)}>
            {t("Practice offline", "ఆఫ్‌లైన్ సాధన")} <ChevronRight />
          </button>
          <p className="fine">
            {t(
              "Virtual coins only. No cash value.",
              "ఆట నాణేలు మాత్రమే. నగదు విలువ లేదు.",
            )}
          </p>
        </section>
      </main>
    );
  }
  function moveInfo(id: string) {
    const ability = signature(id);
    return (
      <p className="sig-info">
        <span style={{ color: ability.accent }}>
          {t(ability.name, ability.te)}
        </span>{" "}
        · {ability.cost} SP · {(ability.cd / 30).toFixed(1)}s
      </p>
    );
  }

  function controlSelection() {
    const count = o.visibleActions.filter(Boolean).length;
    return (
      <details className="tune">
        <summary>
          {t("Customize battle controls", "కంట్రోల్స్ ఎంచుకోండి")} ({count}/11)
        </summary>
        <button type="button" className="wide" disabled={!!code || !!tournamentCode || solo} onClick={() => setHudEditing(true)}>
          {t("Edit HUD layout", "కంట్రోల్స్ అమరిక")}
        </button>
        {actions.slice(0, 11).map((action, i) => (
          <label key={action} className="toggle">
            {o.te ? teActions[i] : action}
            <input
              type="checkbox"
              checked={o.visibleActions[i]}
              disabled={count === 1 && o.visibleActions[i]}
              onChange={(e) => {
                const visibleActions = [...o.visibleActions];
                visibleActions[i] = e.target.checked;
                set({ visibleActions });
              }}
            />
          </label>
        ))}
        <button
          type="button"
          onClick={() => set({ visibleActions: [...defaults.visibleActions] })}
        >
          {t("Show all controls", "అన్నీ చూపించు")}
        </button>
      </details>
    );
  }

  function tuning(offline = false) {
    return (
      <div className="tune">
        <label>
          {t("Impact intensity", "ప్రభావం")} {o.intensity}%
          <input
            type="range"
            aria-label="Impact intensity"
            min={0}
            max={100}
            value={o.intensity}
            onChange={(e) => set({ intensity: +e.target.value })}
          />
        </label>
        <label>
          {t("Reduce flashes", "వెలుగులు తగ్గించు")}
          <input
            type="checkbox"
            checked={o.dim}
            onChange={() => set({ dim: !o.dim })}
          />
        </label>
        {offline && (
          <>
            <label>
              {t("Reduce motion", "కదలిక తగ్గించండి")}
              <input
                type="checkbox"
                checked={o.reduce}
                onChange={() => set({ reduce: !o.reduce })}
              />
            </label>
            <label>
              {t("High contrast", "అధిక కాంట్రాస్ట్")}
              <input
                type="checkbox"
                checked={o.contrast}
                onChange={() => set({ contrast: !o.contrast })}
              />
            </label>
            <label>
              {t("Volume", "శబ్దం")}
              <input
                type="range"
                aria-label="Volume"
                min="0"
                max="100"
                value={o.volume}
                onChange={(e) => set({ volume: +e.target.value })}
              />
            </label>
            <div className="row wrap">
              {o.keys.map((key, i) => (
                <button key={i} onClick={() => bind(i)}>
                  {o.te ? teActions[i] : actions[i]}{" "}
                  <kbd>{binding === i ? "…" : keyName(key)}</kbd>
                </button>
              ))}
            </div>
            <button
              className="plain"
              onClick={() => {
                bind(-1);
                option(defaults);
              }}
            >
              {t("Restore defaults", "రీసెట్")}
            </button>
          </>
        )}
      </div>
    );
  }
  function training() {
    const practiceId = user?.loadout.bird || trainingBird;
    return (
      <section className="training sheet">
        <div className="eyebrow">
          <Swords /> {t("Solo • Offline", "ఒంటరి సాధన")}
        </div>
        <h2>{t("Practice arena", "సాధన బరి")}</h2>
        <p>
          {t(
            "Face a computer opponent. No coins or rank at stake.",
            "కంప్యూటర్‌తో ఆడండి. నాణేలు, ర్యాంకు మారవు.",
          )}
        </p>
        <div className="switch">
          {["Easy", "Medium", "Hard"].map((v, i) => (
            <button
              key={i}
              className={level === i ? "chosen" : ""}
              onClick={() => difficulty(i)}
            >
              {t(v, ["సులభం", "మధ్యస్థం", "కష్టం"][i])}
            </button>
          ))}
        </div>
        <div className="fighter-line">
          <img src={portraits?.[practiceId] || "/" + practiceId + ".webp"} />
          <div>
            <small>{t("Your rooster", "మీ పుంజు")}</small>
            <h3>{itemName(practiceId)}</h3>
          </div>
          {!user?.loadout.bird && (
            <div className="row" style={{ marginLeft: "auto" }}>
              {[-1, 1].map((k) => (
                <button
                  key={k}
                  aria-label={k === 1 ? "Next" : "Previous"}
                  onClick={() =>
                    chooseTraining(
                      roster[
                        (roster.findIndex((b) => b.id === trainingBird) +
                          20 +
                          k) %
                        20
                      ].id,
                    )
                  }
                >
                  {k === 1 ? <ChevronRight /> : <ChevronLeft />}
                </button>
              ))}
            </div>
          )}
        </div>
        {moveInfo(practiceId)}
        <ArenaPicker
          choice={arena}
          opts={o}
          select={(n) => chooseArena(n < 0 ? Math.floor(Math.random() * 8) : n)}
        />
        <p>
          {t(
            "Move with WASD, arrows or joystick. Jump + Attack to clash. Earn power on hits and blocks. Switch boost type, then spend 35% or save 100% for Ultimate.",
            "దూకి దాడి చేయండి. దాడి, రక్షణతో శక్తిని పెంచండి. బూస్ట్‌కు 35%, అల్టిమేట్‌కు 100% కావాలి.",
          )}
        </p>
        <p className="guide">
          {actions.map((a, i) => (
            <span key={i}>
              <kbd>{keyName(o.keys[i])}</kbd> {o.te ? teActions[i] : a}
            </span>
          ))}
        </p>
        <button
          className="primary wide"
          disabled={busy}
          onClick={() =>
            attempt(async () => {
              await warm(arena);
              setTutorialMode(false);
              play(true);
            })
          }
        >
          {t("Start practice", "సాధన మొదలుపెట్టు")}
          <ArrowRight />
        </button>
        <button className="wide tutorial-entry" disabled={busy} onClick={startTutorial}>
          <BookOpen size={18} /> {tutorialDone ? t("Replay guided tutorial", "మళ్లీ ట్యుటోరియల్") : t("Guided tutorial", "ట్యుటోరియల్")}
        </button>
        {standalone && (
          <details className="tune">
            <summary>
              {t("Effects & key settings", "కంట్రోల్స్ మరియు ప్రభావాలు")}
            </summary>
            {tuning(true)}
          </details>
        )}
        {standalone ? (
          <div className="row">
            <button
              onClick={() =>
                set({ quality: o.quality === "Low" ? "High" : "Low" })
              }
            >
              {t("Graphics", "గ్రాఫిక్స్")} · {o.quality}
            </button>
            <button onClick={() => set({ touch: !o.touch })}>
              {o.touch ? t("Touch", "టచ్") : t("Keyboard", "కీబోర్డ్")}
            </button>
          </div>
        ) : (
          <button className="plain wide" onClick={() => go(0)}>
            {t("Back", "వెనక్కి")}
          </button>
        )}
      </section>
    );
  }
  function home(u: Account) {
    const id = u.loadout.bird;
    return (
      <section className="home">
        <div className="homeTitle">
          <div className="eyebrow">
            <Flame />
            {t("Sankranti festival", "సంక్రాంతి పండుగ")}
          </div>
          <h1>
            PUNJU
            <br />
            <span>FIGHT</span>
          </h1>
          <h3>పుంజు ఫైట్</h3>
        </div>
        <div className="stage">
          <Scene kit={id ? u.loadout : { bird: "r0" }} opts={o} />
          <div className="modelLabel">
            <small>
              <Rotate3D /> {t("Drag to rotate", "తిప్పి చూడండి")}
            </small>
            <h2>{itemName(id || "r0")}</h2>
            <p>
              {id
                ? Object.keys(u.loadout).length > 1
                  ? names(
                    Object.fromEntries(
                      Object.entries(u.loadout).filter(([k]) => k !== "bird"),
                    ),
                    o.te,
                  )
                  : t("No gear equipped", "సామగ్రి లేదు")
                : t(
                  "Preview • Choose your first rooster",
                  "మీ మొదటి పుంజును ఎంచుకోండి",
                )}
            </p>
          </div>
        </div>
        <PageRegion className="homeActions" te={o.te}>
          <div className="record">
            {[
              [u.wins, t("Wins", "విజయాలు")],
              [u.losses, t("Losses", "ఓటములు")],
              ["#" + u.rank, t("Rank", "ర్యాంకు")],
              [
                u.owned.filter((v) => v[0] === "r").length,
                t("Owned", "పుంజులు"),
              ],
            ].map(([n, l]) => (
              <span key={l}>
                <b>{n}</b>
                {l}
              </span>
            ))}
          </div>
          <button
            className="primary wide"
            onClick={() =>
              navigate(id ? 4 : u.owned.some((v) => v[0] === "r") ? 3 : 1)
            }
          >
            {id ? <Swords /> : <Feather />}
            {id
              ? t("Play online", "ఆన్‌లైన్ ఆడు")
              : t("Choose a rooster", "పుంజును ఎంచుకోండి")}
            <ArrowRight />
          </button>
          <button className="wide" onClick={() => go(9)}>
            {t("Practice vs AI", "సాధన")}
          </button>
          <button
            className="wide rewardLink"
            aria-label="Daily rewards"
            onClick={() => go(10)}
          >
            <Gift size={20} />
            {t("Daily rewards", "రోజువారీ బహుమతులు")}
            {u.daily?.available && <span>+{coins(u.daily.day * 10000)}</span>}
          </button>
          <button className="plain wide" onClick={() => go(8)}>
            {t("How to play", "ఆట విధానం")} <ChevronRight />
          </button>
          <button className="wide tutorial-home" disabled={busy} onClick={startTutorial}>
            <BookOpen size={17} /> {tutorialDone ? t("Replay tutorial", "మళ్లీ ట్యుటోరియల్") : t("Tutorial", "ట్యుటోరియల్")}
          </button>
        </PageRegion>
      </section>
    );
  }
  function gearText(b: GearBonus) {
    const parts = [
      b.power ? t("Attack damage", "దాడి") + " +" + b.power : "",
      b.armor ? t("Defense", "రక్షణ") + " +" + b.armor : "",
      b.speed ? t("Movement", "వేగం") + " +" + b.speed + t("/sec", "/సె.") : "",
      b.regen ? t("Stamina recovery", "శక్తి రికవరీ") + " +" + b.regen + t("/sec", "/సె.") : "",
    ].filter(Boolean);
    return parts.join(" · ") || t("No gear bonus", "గేర్ బోనస్ లేదు");
  }
  function shop(u: Account) {
    const own = screen === 3,
      gear = screen === 2;
    const list = Object.values(items).filter((i) =>
      own ? u.owned.includes(i.id) : i.slot === filter,
    );
    const it = list.find((i) => i.id === choice) ?? list[0];
    if (!it)
      return (
        <div className="sheet">
          <h2>{t("Your inventory is empty", "మీ సేకరణ ఖాళీగా ఉంది")}</h2>
          <button onClick={() => navigate(1)}>{t("Visit shop", "అంగడి")}</button>
        </div>
      );
    const bird = it.slot === "bird",
      has = u.owned.includes(it.id),
      on = u.loadout[it.slot as keyof Kit] === it.id;
    const kit: Kit = { bird: "r0", ...u.loadout, [it.slot]: it.id };
    async function act() {
      await attempt(async () => {
        const p = await request(has ? "equip" : "buy", { item: it.id });
        setUser(p);
        fx(o, "equip");
        notify(
          has
            ? on
              ? t("Removed", "తీసివేశారు")
              : t("Selected", "ఎంచుకున్నారు")
            : t("Purchased. Select to use it.", "కొనుగోలు చేశారు. ఇప్పుడు ఎంచుకోండి."),
        );
      });
    }
    return (
      <section className="shop">
        <div className="catalog">
          <div className="row">
            <h2>{screenName(screen)}</h2>
            <small>
              {list.length} {t("items", "వస్తువులు")}
            </small>
          </div>
          {gear && (
            <div className="switch">
              {["blade", "guard", "skin"].map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    filterBy(k);
                    pick(Object.values(items).find((i) => i.slot === k)!.id);
                  }}
                  className={filter === k ? "chosen" : ""}
                >
                  {labels[k][Number(o.te)]}
                </button>
              ))}
            </div>
          )}
          <PageRegion className="grid" te={o.te}>
            {list.map((i) => (
              <button
                key={i.id}
                data-item={i.id}
                className={
                  "card " + i.rarity + (i.id === it.id ? " chosen" : "")
                }
                onClick={() => pick(i.id)}
              >
                {i.slot === "bird" ? (
                  <img src={"/" + i.id + ".webp"} alt="" />
                ) : (
                  <span style={{ color: i.colors[0] }}>
                    {i.slot === "blade" ? (
                      <Swords />
                    ) : i.slot === "guard" ? (
                      <Shield />
                    ) : (
                      <Feather />
                    )}
                  </span>
                )}
                <b>{itemName(i.id)}</b>
                <small>
                  {u.owned.includes(i.id) ? (
                    <>
                      <Check size={14} />
                      {Object.values(u.loadout).includes(i.id)
                        ? t("Equipped", "ఎంపిక")
                        : t("Owned", "కొన్నవి")}
                    </>
                  ) : (
                    cost(i.price)
                  )}
                </small>
              </button>
            ))}
          </PageRegion>
        </div>
        <PageRegion className="inspect" te={o.te}>
          <div className="row">
            <span className={"rarity " + it.rarity}>{it.rarity}</span>
            <small>
              <Rotate3D /> {t("Drag for 360°", "తిప్పి చూడండి")}
            </small>
          </div>
          <Scene kit={kit} opts={o} />
          <div className="detail">
            <h2>{itemName(it.id)}</h2>
            {bird && moveInfo(it.id)}
            {bird ? (
              <div className="stats">
                {it.stats!.map((v, i) => (
                  <div key={i}>
                    <small>
                      {t(
                        ["Energy", "Agility", "Defense", "Power"][i],
                        ["శక్తి", "వేగం", "రక్షణ", "దాడి"][i],
                      )}{" "}
                      <b>{v}</b>
                    </small>
                    <div>
                      <i style={{ width: v + "%" }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="gear-bonus" data-gear-bonus>
                {gearText(gearBonus({ [it.slot]: it.id }))}
              </p>
            )}
            <p className="gear-equipped" data-equipped-bonus>
              <b>{t("Equipped bonus", "ఎంపిక బోనస్")}:</b> {gearText(gearBonus(u.loadout))}
              <br /><small>{t("Friendly & Practice only; ranked and tournament use base stats. Same bonus at every rarity.", "స్నేహితుల ఆట, సాధనలో మాత్రమే. ర్యాంక్, టోర్నమెంట్‌లో అసలు శక్తి. రారిటీ మారినా బోనస్ అదే.")}</small>
            </p>
            <div className="row">
              <button
                data-action="item"
                className="primary grow"
                disabled={
                  busy || (on && bird) || (!has && u.balance < it.price)
                }
                onClick={act}
              >
                {!has ? (
                  <>
                    {u.balance < it.price
                      ? t("Insufficient", "నాణేలు తక్కువ")
                      : t("Buy", "కొనండి")}{" "}
                    {cost(it.price)}
                  </>
                ) : on ? (
                  bird ? (
                    t("Selected", "ఎంపిక")
                  ) : (
                    t("Unequip", "తీయండి")
                  )
                ) : bird ? (
                  t("Select", "ఎంచుకోండి")
                ) : (
                  t("Equip", "ధరించండి")
                )}
              </button>
              {u.loadout.bird && (
                <button onClick={() => go(4)}>
                  {code ? t("Room", "గది") : t("Online", "ఆన్‌లైన్")}{" "}
                  <ChevronRight />
                </button>
              )}
            </div>
          </div>
        </PageRegion>
      </section>
    );
  }
  function lobby(u: Account) {
    if (!u.loadout.bird)
      return (
        <section className="sheet">
          <h2>{t("Choose a rooster first", "ముందు పుంజును ఎంచుకోండి")}</h2>
          <button className="primary" onClick={() => navigate(1)}>
            {screenName(1)}
          </button>
          <WatchEntry te={o.te} watch={setWatchCode} />
        </section>
      );
    if (!code && tournamentCode)
      return tournament ? (
        <TournamentPanel
          data={tournament}
          te={o.te}
          busy={busy}
          start={() =>
            void attempt(async () =>
              applyTournament(
                await request("tournament-start", { code: tournament.code }),
              ),
            )
          }
          leave={closeTournament}
          enter={(c) => room(c)}
          watch={setWatchCode}
          notify={notify}
        />
      ) : (
        <div className="sheet">
          {t("Loading tournament…", "టోర్నమెంట్ లోడ్ అవుతోంది…")}
        </div>
      );
    if (!code) {
      const modes = [
        ["create", "Create room", "గది సృష్టించు", Users],
        ["ranked", "Ranked match", "ర్యాంక్ మ్యాచ్", Medal],
        ["watch", "Spectator mode", "వీక్షకుల మోడ్", Eye],
        ["join", "Join room", "గదిలో చేరు", Swords],
        ["tcreate", "Create tournament", "టోర్నమెంట్ సృష్టించు", Trophy],
        ["tjoin", "Join tournament", "టోర్నమెంట్‌లో చేరు", Crown],
      ] as const;
      const selected = modes.find(([id]) => id === onlineMode);
      const joinForm = (tournamentJoin: boolean) => (
        <form className="row" onSubmit={(e) => {
          e.preventDefault();
          const c = String(new FormData(e.currentTarget).get("code")).trim().toUpperCase();
          void attempt(async () => {
            if (tournamentJoin)
              applyTournament(await request("tournament-join", { code: c }));
            else room((await request("join", { code: c })).code);
          });
        }}>
          <input name="code" aria-label={tournamentJoin ? "Tournament code" : "Room code"}
            required placeholder="ABCD2345" pattern="[A-Za-z0-9]{8}" maxLength={8} />
          <button className="primary" disabled={busy}>{t("Join", "చేరు")}</button>
        </form>
      );
      return (
        <section className="sheet online-menu" key={onlineMode || "modes"}>
          <div className="row online-title">
            <h2>{selected ? t(selected[1], selected[2]) : t("Online lobby", "ఆన్‌లైన్ లాబీ")}</h2>
            {selected ? (
              <button onClick={() => setOnlineMode("")}><ChevronLeft />{t("Back", "వెనక్కి")}</button>
            ) : (
              <button onClick={() => navigate(3)}>{names(u.loadout, o.te)} · {t("Edit", "మార్చు")}</button>
            )}
          </div>
          {!selected ? (
            <div className="online-cards">
              {modes.map(([id, en, te, Icon]) => (
                <button key={id} className="online-mode-card" onClick={() => setOnlineMode(id)}>
                  <Icon /><strong>{t(en, te)}</strong>
                </button>
              ))}
            </div>
          ) : (
            <div className="online-mode-detail">
              {onlineMode === "create" && <>
                <p>{t("Create a private room and share its code with a friend.", "గది సృష్టించి కోడ్ స్నేహితుడికి పంపండి.")}</p>
                <button className="primary wide" disabled={busy} onClick={() =>
                  void attempt(async () => room((await request("rooms", {})).code))}>
                  {t("Create room", "గది సృష్టించు")}<ArrowRight />
                </button>
              </>}
              {onlineMode === "ranked" && <>
                <p>{u.tier || "Bronze"} · {u.rating ?? 1000} RP · {t("No coin stake", "ఉచితం")}</p>
                <button className="primary wide" disabled={busy} onClick={() =>
                  void attempt(async () => room((await request("ranked-rooms", {})).code))}>
                  {t("Create ranked room", "ర్యాంక్ గది సృష్టించు")}
                </button>
              </>}
              {onlineMode === "watch" && <WatchEntry te={o.te} watch={setWatchCode} />}
              {onlineMode === "join" && <><p>{t("Enter a friend's room code", "స్నేహితుడి కోడ్ ఇవ్వండి")}</p>{joinForm(false)}</>}
              {onlineMode === "tcreate" && <>
                <p>{t("2–8 friends • knockout bracket • free entry", "2–8 స్నేహితులు • ఉచిత ప్రవేశం")}</p>
                <button className="primary wide" disabled={busy} onClick={() =>
                  void attempt(async () => applyTournament(await request("tournaments", {})))}>
                  {t("Create tournament", "టోర్నమెంట్ సృష్టించు")}
                </button>
              </>}
              {onlineMode === "tjoin" && <><p>{t("Enter a tournament code", "టోర్నమెంట్ కోడ్ ఇవ్వండి")}</p>{joinForm(true)}</>}
            </div>
          )}
        </section>
      );
    }
    if (!snap) return <div className="sheet">{link || "Connecting…"}</div>;
    const p = snap.people[me],
      other = snap.people[1 - me],
      ok =
        p.online &&
        other?.online &&
        p.loaded &&
        other.loaded &&
        other.stake === p.stake &&
        (p.balance ?? 0) >= p.stake &&
        (other.balance ?? 0) >= other.stake;
    return (
      <section className="sheet room">
        <div className="row">
          <small>
            {snap.mode === "ranked"
              ? t("Ranked • no stake", "ర్యాంక్ • ఉచితం")
              : snap.mode === "tournament"
                ? t("Tournament round", "టోర్నమెంట్ రౌండ్")
                : t("Private room", "ప్రైవేటు గది")}
          </small>
          <button
            className="code"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code);
                notify(t("Copied", "కాపీ అయింది"));
              } catch {
                notify(code);
              }
            }}
          >
            <b data-testid="code">{code}</b>
            <Copy />
          </button>
        </div>
        <ArenaPicker
          key={snap.id}
          choice={snap.arena}
          opts={o}
          select={(n) => send("arena", n, snap)}
          room={snap}
          me={me}
          vote={send}
        />
        <div className="pair">
          {[0, 1].map((i) => {
            const a = snap.people[i];
            return a ? (
              <div key={i}>
                <img src={"/" + a.kit.bird + ".webp"} />
                <h3>
                  {a.badge && <Crown size={17} />} {a.name}
                </h3>
                <small className="available">
                  {t("Available", "నిల్వ")} · {coins(a.balance ?? 0)}
                </small>
                <small>
                  {a.online ? a.lag + " ms" : t("Offline", "ఆఫ్‌లైన్")} ·{" "}
                  {a.ready ? "✓ " + t("Ready", "సిద్ధం") : t("Choosing", "ఎంపిక")}
                </small>
                <p>{names(a.kit, o.te)}</p>
                {cost(a.stake)}
              </div>
            ) : (
              <div key={i}>
                <Users />
                <p>{t("Share the code with a friend", "స్నేహితుడికి కోడ్ పంపండి")}</p>
              </div>
            );
          })}
        </div>
        <div className="row">
          <button onClick={() => navigate(3)}>
            {t("Change loadout", "సామగ్రి మార్చు")}
          </button>
          <small>
            {snap.mode === "friendly" || !snap.mode
              ? t("Virtual stake each", "ఒక్కొక్కరి నాణేలు")
              : t("Free competition", "ఉచిత పోటీ")}
          </small>
        </div>
        {(!snap.mode || snap.mode === "friendly") && (
          <Offers
            key={"offers-" + snap.id}
            s={snap}
            me={me}
            te={o.te}
            send={send}
          />
        )}
        <p>
          {!other
            ? t("Waiting for a friend", "వేచి ఉండండి")
            : other.stake !== p.stake
              ? t(
                "Both players must choose the same amount.",
                "ఇద్దరూ ఒకే మొత్తం ఎంచుకోండి.",
              )
              : !other.online || !p.online
                ? t("Waiting for both players to connect…", "ఇద్దరూ కనెక్ట్ అయ్యే వరకు వేచి ఉండండి…")
                : !other.loaded || !p.loaded
                  ? t("Loading the arena…", "బరి లోడ్ అవుతోంది…")
                  : (p.balance ?? 0) < p.stake
                    ? t("Insufficient coins", "నాణేలు తక్కువ")
                    : t(
                      snap.mode && snap.mode !== "friendly"
                        ? "Both players must be ready. Leaving during play forfeits the round."
                        : "Both ready locks the coins. Leaving during play forfeits the round.",
                      snap.mode && snap.mode !== "friendly"
                        ? "ఇద్దరూ సిద్ధం కావాలి. ఆటలో వదిలేస్తే ఓటమి."
                        : "ఇద్దరూ సిద్ధమైతే నాణేలు లాక్ అవుతాయి. ఆటలో వదిలేస్తే ఓటమి.",
                    )}
        </p>
        <div className="row">
          <button onClick={() => send("leave")}>{t("Cancel", "రద్దు")}</button>
          <button
            className="primary grow"
            disabled={!ok || !!link}
            onClick={() => send("ready", !p.ready, snap)}
          >
            {p.ready
              ? t("Undo ready", "రద్దు చేయి")
              : t("Confirm & ready", "సిద్ధం")}{" "}
            {p.stake > 0 && cost(p.stake)}
          </button>
        </div>
      </section>
    );
  }
  function extras(u: Account) {
    if (screen === 10)
      return <Rewards u={u} o={o} apply={setUser} back={() => go(0)} />;
    return (
      <section className="sheet extra">
        <div className="row">
          <h2>{screenName(screen)}</h2>
          <button className="plain" onClick={() => go(0)}>
            <ChevronLeft />
            {screenName(0)}
          </button>
        </div>
        {screen === 5 && (
          <>
            <div className="row competition-tabs">
              <button
                className={rankedOnly ? "primary" : ""}
                onClick={() => setRankedOnly(true)}
              >
                {t("Ranked", "ర్యాంక్")}
              </button>
              <button
                className={!rankedOnly ? "primary" : ""}
                onClick={() => setRankedOnly(false)}
              >
                {t("All matches", "అన్ని ఆటలు")}
              </button>
            </div>
            {rankedOnly && (
              <p>
                {u.tier || "Bronze"} · {u.rating ?? 1000} RP · Bronze &lt;1100 /
                Silver 1100 / Gold 1300 / Diamond 1500
              </p>
            )}
            {leaders.length === 0 && (
              <p>{t("No leaderboard entries yet.", "ఇంకా ర్యాంకులు లేవు.")}</p>
            )}
            {leaders.map((a) => (
              <div className="leader" key={a.name}>
                <Medal />
                <b>#{a.rank}</b>
                <span>{a.name}</span>
                {rankedOnly && (
                  <strong className="gold">
                    {a.tier} · {a.rating} RP
                  </strong>
                )}
                {a.wins} W &nbsp; {a.losses} L &nbsp; {a.draws} D
              </div>
            ))}
          </>
        )}
        {screen === 6 && (
          <>
            <p>
              <Medal size={18} /> {u.tier || "Bronze"} · {u.rating ?? 1000} RP ·{" "}
              {u.ranked_games ?? 0} {t("ranked games", "ర్యాంక్ ఆటలు")}
            </p>
            <p>
              <Trophy size={18} /> {u.tournament_wins ?? 0}{" "}
              {t("tournament trophies", "టోర్నమెంట్ ట్రోఫీలు")}
            </p>
            <h3>
              {u.name} • #{u.rank}{" "}
              {u.daily?.badge && (
                <span className="crown">
                  <Crown size={19} /> Festival Crown
                </span>
              )}
            </h3>
            <p>
              {u.wins} {t("wins", "విజయాలు")} • {u.losses} {t("losses", "ఓటములు")}{" "}
              • {u.draws} {t("draws", "సమం")}
            </p>
            <h3>{t("Equipped", "ఎంపిక")}</h3>
            <p>{names(u.loadout, o.te) || "—"}</p>
            <p>{t("Equipped bonus", "ఎంపిక బోనస్")}: {gearText(gearBonus(u.loadout))}</p>
            <h3>{screenName(3)}</h3>
            <p>{u.owned.map(itemName).join(" · ") || "—"}</p>
            <details className="ledger">
              <summary>{t("Wallet history", "నాణేల చరిత్ర")}</summary>
              {u.ledger?.map((v) => (
                <div className="row" key={v.event}>
                  <small>
                    {new Date(v.created * 1000).toLocaleDateString()}
                  </small>
                  <span>
                    {
                      (
                        {
                          lock: "Stake",
                          settle: "Settlement",
                          daily: "Daily reward",
                          buy: "Purchase",
                          welcome: "Welcome",
                        } as Record<string, string>
                      )[v.event.split(":")[0]]
                    }{" "}
                    {v.event.startsWith("buy:")
                      ? itemName(v.event.slice(4))
                      : v.event.startsWith("lock:") ||
                        v.event.startsWith("settle:")
                        ? "#" + v.event.slice(-6)
                        : ""}
                  </span>
                  <b>
                    {v.amount > 0 ? "+" : ""}
                    {coins(v.amount)}
                  </b>
                </div>
              ))}
            </details>
            <h3>{t("Match history", "ఆటల చరిత్ర")}</h3>
            {u.history.length === 0 ? (
              <p>{t("No online rounds yet.", "ఇంకా ఆడలేదు.")}</p>
            ) : (
              u.history.map((h) => (
                <div className="leader" key={h.id}>
                  <b>{h.result}</b>
                  <span>
                    {h.rival}
                    <small>
                      {new Date(h.created * 1000).toLocaleDateString()} ·{" "}
                      {h.reason} · {stages[h.arena ?? 0][Number(o.te)]} ·{" "}
                      {coins(h.pool ?? 0)}
                    </small>
                  </span>
                  {cost(h.delta)}
                </div>
              ))
            )}
            <button
              className="wide"
              onClick={() =>
                attempt(async () => {
                  await request("logout", {});
                  setTournament(null);
                  setTournamentCode("");
                  setUser(null);
                  sign(false);
                  go(0);
                })
              }
            >
              <LogOut />
              {t("Log out", "నిష్క్రమించు")}
            </button>
          </>
        )}
        {screen === 7 && (
          <>
            <div className="row">
              {opts}
              <input
                aria-label="Volume"
                type="range"
                min="0"
                max="100"
                value={o.volume}
                onChange={(e) => set({ volume: +e.target.value })}
              />
              {o.volume}%
            </div>
            <p>{t("Graphics quality", "గ్రాఫిక్స్ నాణ్యత")}</p>
            <div className="switch">
              {["Low", "High"].map((v, i) => (
                <button
                  key={v}
                  className={o.quality === v ? "chosen" : ""}
                  onClick={() => set({ quality: v })}
                >
                  {t(v, ["తక్కువ", "ఎక్కువ"][i])}
                </button>
              ))}
            </div>
            {(["reduce", "contrast", "touch"] as const).map((k, i) => (
              <label key={k} className="toggle">
                {t(
                  ["Reduce motion", "High contrast", "Touch controls"][i],
                  ["కదలిక తగ్గించండి", "అధిక కాంట్రాస్ట్", "టచ్ కంట్రోల్స్"][i],
                )}
                <input
                  type="checkbox"
                  checked={o[k]}
                  onChange={() => set({ [k]: !o[k] })}
                />
              </label>
            ))}
            {tuning()}
            {controlSelection()}
            <h3>{t("Action keys", "కీలు")}</h3>
            <div className="row wrap">
              {o.keys.map((key, i) => (
                <button key={i} onClick={() => bind(i)}>
                  {o.te ? teActions[i] : actions[i]}{" "}
                  <kbd>{binding === i ? "…" : keyName(key)}</kbd>
                </button>
              ))}
            </div>
            <button
              className="plain"
              onClick={() => {
                bind(-1);
                option(defaults);
              }}
            >
              {t("Restore defaults", "రీసెట్")}
            </button>
          </>
        )}
        {screen === 8 && (
          <>
            <h3>{t("1 • Choose a rooster", "1 • పుంజును ఎంచుకోండి")}</h3>
            <p>
              {t(
                "Buy one in Shop, then press Select. Try the 360° view. All birds have the same total base attribute points. Gear grants small bonuses in friendly and practice matches; ranked and tournaments use base stats.",
                "అంగడిలో పుంజును కొని ఎంచుకోండి. స్నేహితుల ఆట, సాధనలో సామగ్రి చిన్న బోనస్ ఇస్తుంది. ర్యాంక్, టోర్నమెంట్‌లో అసలు శక్తి మాత్రమే.",
              )}
            </p>
            <h3>{t("2 • Watch the rings", "2 • వలయాలు")}</h3>
            <p>
              {t(
                "Your ring is cyan. Use WASD, arrows or the joystick to get close. You automatically face your rival. The upper bar is health. Gold is stamina. Purple power builds on hits and blocks. Use Attack early in a Jump to clash in the air.",
                "మీ వలయం నీలం. జాయ్‌స్టిక్‌తో దగ్గరకు వెళ్లండి. పై గీత ఆరోగ్యం. బంగారు గీత శక్తి.",
              )}
            </p>
            {actions.map((a, i) => (
              <p key={a}>
                <kbd>{keyName(o.keys[i])}</kbd> <b>{o.te ? teActions[i] : a}</b>{" "}
                ·{" "}
                {o.te
                  ? [
                    "దగ్గరగా దాడి చేయండి",
                    "దూకి దాడి తప్పించుకోండి",
                    "వేగంగా పక్కకు కదలండి",
                    "శక్తివంతమైన దాడి",
                    "నష్టం తగ్గించండి",
                    "మూడు దాడులు. 28 SP.",
                    "35% శక్తితో 4 సెకన్ల బూస్ట్.",
                    "100% శక్తితో భారీ దాడి.",
                    "ఎడమ కాలు · 18 SP",
                    "కుడి కాలు · 22 SP",
                    "దూకి దాడి · 24 SP",
                    "వేగం, దాడి, రక్షణ, సత్తువలో ఒకటి ఎంచుకోండి.",
                  ][i]
                  : [
                    "Hold to strike within 2.55 units. Costs 12.",
                    "Leap over a hit. Costs 12.",
                    "Dash in your movement direction or away. Costs 19.",
                    "Your signature move. Check stamina cost and cooldown in the shop. Dodge or jump before it lands.",
                    "Hold to absorb about 80% of a hit. Uses stamina.",
                    "Three strikes for 28 stamina. Dodge between impacts.",
                    "Spend 35% power for four seconds. Cooldown 10s.",
                    "Spend 100% for a shockwave. Dodge, jump or block the windup.",
                    "Quick left leap. 18 SP, 1.4s cooldown.",
                    "Heavy right leap. 22 SP, 1.7s cooldown.",
                    "Use Jump and Attack together for 24 SP.",
                    "Cycle Speed, Power, Shield or Stamina. Then press Boost.",
                  ][i]}
              </p>
            ))}
            <h3>{t("3 • Choose together", "3 • కలిసి ఎంచుకోండి")}</h3>
            <p>
              {t(
                "Open Online and share the room code privately. Only the host chooses the arena; the other player follows it automatically. Tournament arenas are fixed. Match your offers or choose Free, then both press Confirm & ready after loading. You can switch gear before confirming.",
                "ఆన్‌లైన్‌లో గది కోడ్ పంచుకోండి. హోస్ట్ బరిని ఎంచుకుంటే అతిథికి స్వయంగా మారుతుంది. టోర్నమెంట్ బరి నిర్ణీతం. ఇద్దరూ సమానమైన నాణేలు లేదా ఉచితం ఎంచుకుని, లోడ్ అయ్యాక సిద్ధం నొక్కండి.",
              )}
            </p>
            <h3>{t("4 • Win the round", "4 • గెలుపు")}</h3>
            <p>
              {t(
                "Lead on health after 60 seconds or reduce the other bar to zero. Equal health returns both stakes. Reconnect within 25 seconds after a drop.",
                "60 సెకన్ల తర్వాత ఎక్కువ ఆరోగ్యం ఉన్నవారికి గెలుపు. సమమైతే నాణేలు వాపసు. కనెక్షన్ పోతే 25 సెకన్లలో తిరిగి రండి.",
              )}
            </p>
            <button className="primary" onClick={() => go(9)}>
              {screenName(9)}
              <ArrowRight />
            </button>
          </>
        )}
      </section>
    );
  }
  return (
    <div
      className={
        "app " +
        (o.reduce ? "reduce " : "") +
        (o.contrast ? "contrast " : "") +
        (o.te ? "telugu" : "")
      }
      onPointerDown={unlock}
      onKeyDown={unlock}
    >
      {starting ? (
        <LoadingScreen te={o.te} />
      ) : watchCode && user && !code ? (
        <Spectator
          key={watchCode}
          code={watchCode}
          opts={o}
          exit={() => {
            setWatchCode("");
            go(4);
          }}
        />
      ) : active && snap ? (
        <Fight
          key={snap.id}
          snap={snap}
          opts={tutorialMode ? { ...o, visibleActions: defaults.visibleActions, touch: o.touch || matchMedia("(any-pointer: coarse)").matches } : o}
          me={me}
          ctrl={ctrl}
          tutorial={tutorialMode && tutorialProgress ? tutorialProgress : undefined}
          tutorialSkip={() => {
            lesson.current?.skip();
            if (lesson.current) setTutorialProgress(lesson.current.progress());
          }}
          tutorialRestart={restartTutorial}
          leave={() => {
            if (solo) stopSolo();
            else if (snap.result) clearRoom();
            else send("leave");
          }}
          rematch={() => {
            if (solo) {
              setSnap(null);
              again(rerun + 1);
            } else if (snap.mode !== "tournament") send("rematch");
          }}
        />
      ) : hudEditing && !code && !tournamentCode && !watchCode ? (
        <HudEditor opts={o} kit={user?.loadout.bird ? user.loadout : { bird: trainingBird }} arena={arena}
          onCancel={() => setHudEditing(false)}
          onSave={(hudLayout, visibleActions) => {
            set({ hudLayout, visibleActions });
            setHudEditing(false);
          }}
        />
      ) : !user && screen !== 9 ? (
        welcome()
      ) : (
        <>
          <header>
            <button
              className="plain"
              onClick={() => go(standalone ? 9 : code ? 4 : 0)}
            >
              {brand}
            </button>
            <div className="row">
              {user && (
                <>
                  <button
                    className="player"
                    disabled={!!code}
                    onClick={() => go(6)}
                  >
                    <UserRound />
                    {user.name}
                  </button>
                  {cost(user.balance)}
                </>
              )}
              {opts}
              {user && !code && (
                <button aria-label="Settings" onClick={() => go(7)}>
                  <Settings />
                </button>
              )}
            </div>
          </header>
          <PageRegion key={screen} tag="main" className={"content s" + screen} te={o.te}>
            {screen === 9
              ? training()
              : user
                ? screen === 0
                  ? home(user)
                  : screen <= 3
                    ? shop(user)
                    : screen === 4
                      ? lobby(user)
                      : extras(user)
                : null}
          </PageRegion>
          {user && (
            <nav>
              {(code ? [4, 3, 2, 1] : [0, 1, 2, 3, 4, 5, 6, 8]).map(navButton)}
            </nav>
          )}
        </>
      )}
      <LandscapePrompt enabled={!starting && !active && !watchCode && !hudEditing} te={o.te} />
      {link && code && <div className="notice">{link}</div>}
      {message && (
        <div role="alert" className="toast" onClick={() => notify("")}>
          {message}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if (!standalone && import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => { });
