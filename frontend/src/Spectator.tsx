import { FormEvent, useEffect, useState } from "react";
import { Eye, LogOut, RefreshCw } from "lucide-react";
import { Fighter, Kit, Options, Snapshot, request } from "./game";
import { Scene } from "./Scene";

type WatchState = {
  type: "watch-state";
  code: string;
  id: string;
  mode: "friendly" | "ranked" | "tournament";
  state: string;
  arena: number;
  frames: number;
  paused: boolean;
  people: { name: string; kit: Kit }[];
  f: Fighter[];
  result: Snapshot["result"];
};

export function WatchEntry({
  te,
  watch,
}: {
  te: boolean;
  watch: (code: string) => void;
}) {
  const t = (a: string, b: string) => (te ? b : a);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("watchCode"))
      .trim()
      .toUpperCase();
    watch(code);
  }
  return (
    <div className="competition-card watch-entry">
      <h3>
        <Eye size={21} /> {t("Spectator mode", "వీక్షకుల మోడ్")}
      </h3>
      <p>
        {t("Watch a room without joining the fight.", "పోటీలో చేరకుండా మ్యాచ్ చూడండి.")}
      </p>
      <form className="row" onSubmit={submit}>
        <input
          name="watchCode"
          aria-label="Watch room code"
          placeholder="Room code"
          required
          maxLength={8}
          pattern="[A-Za-z0-9]{8}"
        />
        <button className="primary" type="submit">
          {t("Watch match", "మ్యాచ్ చూడండి")}
        </button>
      </form>
    </div>
  );
}

// Scene gets only display fields; no private player details are supplied by the watch endpoint.
function visualSnapshot(s: WatchState): Snapshot {
  return {
    id: s.id,
    code: s.code,
    mode: s.mode,
    state: s.state,
    version: 0,
    pause: s.paused ? 1 : 0,
    stake: 0,
    arena: s.arena,
    frames: s.frames,
    people: s.people.map((p) => ({
      ...p,
      ready: false,
      stake: 0,
      online: true,
      lag: 0,
      again: false,
    })),
    f: s.f,
    result: s.result,
  };
}

export function Spectator({
  code,
  opts: o,
  exit,
}: {
  code: string;
  opts: Options;
  exit: () => void;
}) {
  const [snap, setSnap] = useState<WatchState | null>(null);
  const [status, setStatus] = useState("Connecting…");
  const [failed, setFailed] = useState(false);
  const [retryKey, retry] = useState(0);
  const t = (a: string, b: string) => (o.te ? b : a);

  useEffect(() => {
    let stopped = false;
    let socket: WebSocket | undefined;
    let timer = 0;
    let attempts = 0;
    let lastFrame = 0;
    let watchdog = 0;
    setSnap(null);
    setFailed(false);
    setStatus("Connecting…");
    function fail(message: string) {
      setStatus(message);
      setFailed(true);
    }
    function retryConnection() {
      if (stopped) return;
      if (++attempts > 6)
        return fail(
          "Connection unavailable. Try again or return to the lobby.",
        );
      setStatus("Reconnecting…");
      clearTimeout(timer);
      timer = window.setTimeout(open, Math.min(3500, 600 * attempts));
    }
    async function open() {
      // A watch ticket is always required, including same-origin local development.
      try {
        const root = (
          import.meta.env.VITE_WS_URL ||
          (location.hostname === "frontend-kushvanth.vercel.app"
            ? "wss://punju-fight.ethiodeploy.app"
            : (location.protocol === "https:" ? "wss://" : "ws://") +
              location.host)
        ).replace(/\/+$/, "");
        const grant = await request("watch-ticket", { code });
        if (stopped) return;
        const w = new WebSocket(root + "/ws/watch/" + code, [
          "punju-watch",
          "watch." + grant.ticket,
        ]);
        socket = w;
        lastFrame = Date.now();
        w.onmessage = (event) => {
          if (stopped || socket !== w) return;
          try {
            const message: WatchState = JSON.parse(event.data);
            if (message.type !== "watch-state" || message.code !== code) return;
            lastFrame = Date.now();
            attempts = 0;
            setSnap(message);
            setStatus("");
            setFailed(false);
          } catch {
            /* malformed message: wait for the next snapshot */
          }
        };
        w.onclose = (event) => {
          if (stopped || socket !== w) return;
          if (event.code === 1000 || event.code === 1008) {
            fail("Watch ended. Return to the lobby or bracket.");
          } else retryConnection();
        };
        // Intentionally no socket.send, input loop, ready, leave, or ping messages.
      } catch (error) {
        if (!stopped && error instanceof TypeError) retryConnection();
        else if (!stopped)
          fail(
            error instanceof Error ? error.message : "Watch room unavailable.",
          );
      }
    }
    void open();
    watchdog = window.setInterval(() => {
      if (
        socket &&
        socket.readyState < WebSocket.CLOSING &&
        Date.now() - lastFrame > 10000
      ) {
        socket.close(4002, "Watch connection stalled");
      }
    }, 2000);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(watchdog);
      if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
    };
  }, [code, retryKey]);

  const playing = snap && snap.f.length === 2 && snap.people.length === 2;
  const winner = snap?.result?.winner;
  return (
    <main className="match watch-view" aria-label="Spectator view">
      {playing && <Scene snap={visualSnapshot(snap)} opts={o} />}
      <header className="watch-header">
        <span className="watch-badge">
          <Eye size={18} /> {t("SPECTATOR", "వీక్షకుడు")} · {code}
        </span>
        <button onClick={exit}>
          <LogOut size={18} /> {t("Exit watch", "వెనక్కి")}
        </button>
      </header>
      {playing ? (
        <>
          <div className="watch-score">
            {snap.people.map((person, index) => (
              <div
                key={index}
                className={"watch-fighter " + (index ? "right" : "left")}
              >
                <b>{person.name}</b>
                <div
                  className="watch-health"
                  aria-label={person.name + " health"}
                >
                  <i
                    style={{
                      width: Math.max(0, Math.min(100, snap.f[index].hp)) + "%",
                    }}
                  />
                </div>
                <small>{snap.f[index].hp} HP</small>
              </div>
            ))}
            <strong className="watch-clock">
              {snap.state === "countdown"
                ? Math.max(1, Math.ceil(-snap.frames / 30))
                : Math.max(
                    0,
                    Math.min(60, Math.ceil((1800 - snap.frames) / 30)),
                  )}
            </strong>
          </div>
          {snap.paused && (
            <div className="watch-notice">
              {t("Match paused · waiting for player", "ఆటగాడి కోసం వేచి ఉండండి")}
            </div>
          )}
          {snap.result && (
            <div className="watch-result">
              <small>{t("MATCH FINISHED", "మ్యాచ్ ముగిసింది")}</small>
              <h2>
                {winner == null
                  ? t("Draw", "సమం")
                  : snap.people[winner].name + (o.te ? " విజేత" : " wins")}
              </h2>
            </div>
          )}
        </>
      ) : (
        <div className="watch-waiting sheet">
          <Eye size={44} />
          <h2>{t("Live spectator", "ప్రత్యక్ష వీక్షణ")}</h2>
          <p>{snap ? snap.people.map((p) => p.name).join(" vs ") : code}</p>
          <p>
            {t(
              "Waiting for the players to start their match…",
              "ఆటగాళ్లు మ్యాచ్ ప్రారంభించే వరకు వేచి ఉండండి…",
            )}
          </p>
        </div>
      )}
      {status && (
        <div className="watch-connection" role="status">
          <span>{status}</span>
          {failed && (
            <button onClick={() => retry((n) => n + 1)}>
              <RefreshCw size={16} /> {t("Retry", "మళ్లీ")}
            </button>
          )}
        </div>
      )}
    </main>
  );
}
