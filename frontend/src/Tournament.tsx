import { FormEvent } from "react";
import { Crown, Trophy, Copy, Users, Eye } from "lucide-react";
import { coins } from "./game";

export type Tournament = {
  code: string;
  state: "waiting" | "active" | "completed" | "cancelled";
  host: boolean;
  members: string[];
  champion: string | null;
  reward: number;
  match: string | null;
  rounds: {
    a: string | null;
    b: string | null;
    winner: string | null;
    status: "bye" | "playing" | "won" | "walkover" | "void";
    attempt: number;
    watchCode?: string | null;
  }[][];
};

export function TournamentEntry({
  te,
  busy,
  create,
  join,
}: {
  te: boolean;
  busy: boolean;
  create: () => void;
  join: (code: string) => void;
}) {
  const t = (a: string, b: string) => (te ? b : a);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    join(
      String(new FormData(e.currentTarget).get("tcode")).trim().toUpperCase(),
    );
  };
  return (
    <div className="competition-card">
      <h3>
        <Trophy /> {t("Sankranti Tournament", "సంక్రాంతి టోర్నమెంట్")}
      </h3>
      <p>
        {t(
          "2–8 friends • live knockout bracket • free entry",
          "2–8 స్నేహితులు • ఉచిత ప్రవేశం",
        )}
      </p>
      <button disabled={busy} className="primary wide" onClick={create}>
        {t("Create tournament", "టోర్నమెంట్ సృష్టించు")}
      </button>
      <form className="row" onSubmit={submit}>
        <input
          name="tcode"
          aria-label="Tournament code"
          required
          placeholder="Tournament code"
          pattern="[A-Za-z0-9]{8}"
          maxLength={8}
        />
        <button disabled={busy}>{t("Join tournament", "చేరు")}</button>
      </form>
    </div>
  );
}

export function TournamentPanel({
  data,
  te,
  busy,
  start,
  leave,
  enter,
  watch,
  notify,
}: {
  data: Tournament;
  te: boolean;
  busy: boolean;
  start: () => void;
  leave: () => void;
  enter: (code: string) => void;
  watch: (code: string) => void;
  notify: (s: string) => void;
}) {
  const t = (a: string, b: string) => (te ? b : a);
  const closed = data.state === "completed" || data.state === "cancelled";
  return (
    <section className="sheet competition-bracket">
      <div className="row">
        <h2>
          <Trophy /> {t("Sankranti Tournament", "సంక్రాంతి టోర్నమెంట్")}
        </h2>
        <button
          className="code"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(data.code);
              notify(t("Copied", "కాపీ అయింది"));
            } catch {
              notify(data.code);
            }
          }}
        >
          <b>{data.code}</b>
          <Copy />
        </button>
      </div>
      <p>
        <Users size={18} /> {data.members.length}/8 ·{" "}
        {t("Free entry • no coin stake", "ఉచిత ప్రవేశం")}
      </p>
      <div className="competition-members">
        {data.members.map((n) => (
          <span key={n}>{n}</span>
        ))}
      </div>
      {data.state === "waiting" && (
        <>
          <p>
            {t(
              "Share this tournament code with friends. The host can start with at least two players.",
              "కోడ్ స్నేహితులకు పంపండి. కనీసం ఇద్దరితో ప్రారంభించవచ్చు.",
            )}
          </p>
          <div className="row">
            {data.host && (
              <button
                disabled={busy || data.members.length < 2}
                className="primary grow"
                onClick={start}
              >
                {t("Start tournament", "ప్రారంభించు")}
              </button>
            )}
            <button disabled={busy} onClick={leave}>
              {data.host ? t("Cancel", "రద్దు") : t("Leave", "వెళ్ళు")}
            </button>
          </div>
        </>
      )}
      {data.state === "active" && (
        <>
          {data.match ? (
            <button className="primary wide" onClick={() => enter(data.match!)}>
              {t("Enter your match", "మీ మ్యాచ్‌లో చేరండి")}
            </button>
          ) : (
            <p>
              {t(
                "Waiting for the next round. The bracket updates automatically.",
                "తదుపరి రౌండ్ కోసం వేచి ఉండండి.",
              )}
            </p>
          )}
        </>
      )}
      {data.champion && (
        <div className="competition-champion">
          <Crown size={40} />
          <h2>{data.champion}</h2>
          <strong>{t("Tournament Champion", "టోర్నమెంట్ విజేత")}</strong>
          <p>
            {data.reward
              ? coins(data.reward) + " " + t("bonus coins", "బోనస్ నాణేలు")
              : t(
                  "Trophy awarded • daily coin bonus already claimed",
                  "ట్రోఫీ అందించారు",
                )}
          </p>
        </div>
      )}
      {data.state === "cancelled" && (
        <p>{t("Tournament ended without a champion.", "టోర్నమెంట్ ముగిసింది.")}</p>
      )}
      {data.rounds.map((round, i) => (
        <div className="competition-round" key={i}>
          <h3>
            {round.length === 1
              ? t("Final", "ఫైనల్")
              : round.length === 2
                ? t("Semifinals", "సెమీఫైనల్")
                : round.length === 4
                  ? t("Quarterfinals", "క్వార్టర్‌ఫైనల్")
                  : `Round ${i + 1}`}
          </h3>
          <div className="competition-pairs">
            {round.map((m, j) => (
              <div className="competition-pair" key={j}>
                <b className={m.winner === m.a ? "gold" : ""}>{m.a || "—"}</b>
                <small>
                  {m.status === "bye" ? t("Bye", "నేరుగా తదుపరి రౌండ్") : "VS"}
                </small>
                <b className={m.b && m.winner === m.b ? "gold" : ""}>
                  {m.b || "—"}
                </b>
                <small>
                  {m.winner
                    ? "✓ " + m.winner
                    : m.status === "void"
                      ? t("No winner", "విజేత లేదు")
                      : m.attempt > 1
                        ? t("Tie replay", "సమం — మళ్లీ మ్యాచ్")
                        : t("In progress", "మ్యాచ్ జరుగుతోంది")}
                </small>
                {m.watchCode && (
                  <button onClick={() => watch(m.watchCode!)}>
                    <Eye size={17} /> {t("Watch", "చూడండి")}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
      {closed && (
        <button className="wide" onClick={leave}>
          {t("Close bracket", "మూసివేయి")}
        </button>
      )}
      <small>
        {t(
          "Same-day champion coin bonus is capped at one. Coins cannot be redeemed.",
          "రోజుకు ఒకసారి బోనస్. నాణేలు నగదుగా మార్చలేరు.",
        )}
      </small>
    </section>
  );
}
