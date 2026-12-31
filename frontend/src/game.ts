import data from "./catalog.json";
import type { HudLayout } from "./hudLayout";
export type Item = (typeof data)[number];
export const items = Object.fromEntries(data.map((i) => [i.id, i])) as Record<
  string,
  Item
>;
export const roster = data.filter((i) => i.slot === "bird");
export type Kit = {
  bird?: string;
  guard?: string;
  skin?: string;
  blade?: string;
};
export type Leader = {
  name: string;
  rank: number;
  rating?: number;
  tier?: string;
  ranked_games?: number;
  wins: number;
  losses: number;
  draws: number;
};
export type Account = Leader & {
  rating?: number;
  tier?: string;
  ranked_games?: number;
  ranked_wins?: number;
  ranked_losses?: number;
  ranked_draws?: number;
  tournament_wins?: number;
  tournament?: string | null;
  daily: {
    day: number;
    available: boolean;
    claimed: number;
    badge: boolean;
    serverTime: number;
    reset: number;
    date: string;
  };
  ledger: { event: string; amount: number; created: number }[];
  owned: string[];
  balance: number;
  loadout: Kit;
  room?: string;
  history: Array<{
    id: string;
    result: string;
    reason: string;
    created: number;
    rival: string;
    arena: number;
    mode?: string;
    pool: number;
    delta: number;
  }>;
};
export type Person = {
  name: string;
  kit: Kit;
  ready: boolean;
  stake: number;
  online: boolean;
  lag: number;
  balance?: number;
  rating?: number;
  ratingDelta?: number;
  badge?: boolean;
  loaded?: boolean;
  again: boolean;
};
export type CombatEvent = {
  id: number;
  kind: string;
  life: number;
  value: number;
};
export type Fighter = {
  bird: string;
  meter: number;
  boost: string;
  buff: number;
  ward: number;
  air: boolean;
  chain: number;
  window: number;
  best: number;
  recoil: number;
  knock: number;
  slow: number;
  serial: number;
  events: CombatEvent[];
  x: number;
  z: number;
  hp: number;
  sp: number;
  move: string;
  age: number;
  speed: number;
  armor: number;
  power: number;
  regen: number;
  cd: number[];
  flash: number;
  hits: number;
  blocks: number;
  damage: number;
  dx: number;
  dz: number;
};
export type Snapshot = {
  mode?: "friendly" | "ranked" | "tournament";
  tournament?: string | null;
  id: string;
  code: string;
  state: string;
  version: number;
  pause: number;
  people: Person[];
  stake: number;
  frames: number;
  arena: number;
  accepted?: boolean;
  f: Fighter[];
  result: null | { winner: number | null; reason: string };
};
export type Control = {
  x: number;
  z: number;
  buttons: number;
  tap?: number;
  paused?: boolean;
  mode?: number;
};
export const neutral = (): Control => ({ x: 0, z: 0, buttons: 0 });
export function sample(c: Control) {
  const move = {
    x: c.x,
    z: c.z,
    buttons: c.buttons | (c.tap || 0),
    mode: c.mode || 0,
  };
  c.tap = 0;
  return move;
}
export const actions = [
  "Attack",
  "Jump",
  "Dodge",
  "Special",
  "Block",
  "Combo",
  "Boost",
  "Ultimate",
  "Left Leg Attack",
  "Right Leg Attack",
  "Jump Attack",
  "Boost type",
];
export const defaults = {
  visibleActions: actions.slice(0, 11).map(() => true),
  hudLayout: null as HudLayout | null,
  te: false,
  volume: 55,
  mute: false,
  quality: "High",
  reduce: false,
  dim: false,
  intensity: 65,
  contrast: false,
  touch: matchMedia("(pointer:coarse)").matches,
  keys: [
    "KeyJ",
    "Space",
    "KeyK",
    "KeyL",
    "KeyI",
    "KeyU",
    "KeyB",
    "KeyO",
    "KeyF",
    "KeyG",
    "KeyH",
    "KeyV",
  ],
};
export type Options = typeof defaults;
export const coins = (n: number) => n.toLocaleString("en-IN");
export async function request(path: string, body?: object) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Game": "punju" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      typeof err.detail === "string"
        ? err.detail
        : "Check your details and try again",
    );
  }
  return res.json();
}
let audio: AudioContext | undefined;
const clipPaths = {
  crowd: "/cheer.mp3",
  victory: "/cheer2.mp3",
  battle: "/battle-rooster.mp3",
};
type Clip = keyof typeof clipPaths;
type Playback = { source: AudioBufferSourceNode; gain: GainNode };
const clipBuffers = new Map<Clip, Promise<AudioBuffer>>();
const playing = new Map<Clip, Playback>();
const pending = new Set<Clip>();
const generation: Record<Clip, number> = { crowd: 0, victory: 0, battle: 0 };
// Peak levels measured from the deployed recordings. Balance them while
// preserving the user's mute and volume preferences.
const clipGain: Record<Clip, number> = {
  crowd: 0.45,
  victory: 3.6,
  battle: 1.75,
};
let mediaLevel = defaults.volume / 100;

function loadClip(name: Clip, context: AudioContext): Promise<AudioBuffer> {
  const cached = clipBuffers.get(name);
  if (cached) return cached;
  const next = fetch(clipPaths[name])
    .then((res) => {
      if (!res.ok) throw new Error(`${name} audio: HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .then((data) => context.decodeAudioData(data))
    .catch((err: unknown) => {
      clipBuffers.delete(name);
      throw err;
    });
  clipBuffers.set(name, next);
  return next;
}

export function unlock() {
  if (!audio || audio.state === "closed") {
    audio = new AudioContext();
    clipBuffers.clear();
  }
  const context = audio;
  if (
    context.state === "suspended" ||
    (context.state as string) === "interrupted"
  ) {
    void context
      .resume()
      .catch((err: unknown) => console.warn("Game audio unlock:", err));
  }
  for (const name of Object.keys(clipPaths) as Clip[]) {
    void loadClip(name, context).catch((err: unknown) =>
      console.warn("Game audio preload:", name, err),
    );
  }
}

export function volume(o: Options) {
  mediaLevel = o.mute ? 0 : o.volume / 100;
  for (const [name, playback] of playing) {
    playback.gain.gain.value = mediaLevel * clipGain[name];
  }
}

function stopClip(name: Clip) {
  generation[name]++;
  pending.delete(name);
  const current = playing.get(name);
  if (!current) return;
  playing.delete(name);
  try {
    current.source.stop();
  } catch {}
  current.source.disconnect();
  current.gain.disconnect();
}

function playClip(name: Clip, o: Options, rate = 1) {
  if (o.mute || o.volume <= 0 || !audio) return;
  if (name === "battle" && (pending.has(name) || playing.has(name))) return;
  const context = audio;
  volume(o);
  stopClip(name);
  const version = generation[name];
  pending.add(name);
  void loadClip(name, context)
    .then((buffer) => {
      if (version !== generation[name]) return;
      pending.delete(name);
      if (context.state !== "running" || mediaLevel <= 0) {
        console.warn("Game audio not running:", name, context.state);
        return;
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      gain.gain.value = mediaLevel * clipGain[name];
      source.connect(gain).connect(context.destination);
      const playback = { source, gain };
      playing.set(name, playback);
      source.onended = () => {
        if (playing.get(name) === playback) playing.delete(name);
        source.disconnect();
        gain.disconnect();
      };
      source.start();
    })
    .catch((err: unknown) => {
      if (version === generation[name]) pending.delete(name);
      console.warn("Game audio playback:", name, err);
    });
}

export function playBattleVoice(o: Options) {
  playClip("battle", o, 0.9 + Math.random() * 0.2);
}

export function stopBattleVoice() {
  stopClip("battle");
}

export function fx(o: Options, kind: string) {
  if (o.mute || !o.volume || !audio) return;
  if (kind === "cheer" || kind === "victory") {
    stopBattleVoice();
    clipGain.crowd = kind === "cheer" ? 1.1 : 0.45;
    playClip("crowd", o);
    if (kind === "victory") playClip("victory", o);
    return;
  }
  const a = audio,
    n = a.createOscillator(),
    g = a.createGain(),
    t = a.currentTime;
  const [start, end, len] =
    kind === "hit"
      ? [170, 40, 0.17]
      : kind === "count"
        ? [660, 440, 0.12]
        : [330, 1100, 0.19];
  n.type = kind === "hit" ? "triangle" : "sine";
  n.frequency.setValueAtTime(start, t);
  n.frequency.exponentialRampToValueAtTime(end, t + len);
  g.gain.setValueAtTime(0.003 * o.volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  n.connect(g);
  g.connect(a.destination);
  n.start();
  n.stop(t + len);
}

// Original short non-musical effects. Unique filter sweeps paired with the signature palette.
export function soundEvent(o: Options, kind: string, tone: number) {
  if (!audio || o.mute || o.volume <= 0) return;
  const a = audio,
    t = a.currentTime;
  if (
    kind === "special" ||
    kind === "ultimate" ||
    kind === "boost" ||
    kind === "left" ||
    kind === "right" ||
    kind === "clash"
  ) {
    const signature = kind === "special",
      deep = kind === "ultimate";
    const base =
      kind === "left"
        ? 259
        : kind === "right"
          ? 186
          : signature
            ? tone
            : deep
              ? 82 + tone * 0.13
              : kind === "boost"
                ? 390
                : 780;
    const length = deep ? 0.7 : signature ? 0.4 : 0.27;
    for (let j = 0; j < 2; j++) {
      const n = a.createOscillator(),
        g = a.createGain(),
        filter = a.createBiquadFilter();
      n.type = j === 0 ? "triangle" : base % 3 === 0 ? "square" : "sawtooth";
      const pitch = base * (j ? 0.54 : 1);
      n.frequency.setValueAtTime(pitch * 0.45, t);
      n.frequency.exponentialRampToValueAtTime(
        pitch * (deep ? 6 : 2.1),
        t + length * 0.69,
      );
      n.frequency.exponentialRampToValueAtTime(
        Math.max(43, pitch * 0.24),
        t + length,
      );
      filter.frequency.setValueAtTime(base * 3, t);
      filter.frequency.exponentialRampToValueAtTime(115, t + length);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(
        o.volume * (j ? 0.00066 : 0.00165),
        t + 0.017,
      );
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      n.connect(filter).connect(g).connect(a.destination);
      n.start(t);
      n.stop(t + length + 0.01);
    }
  } else if (
    [
      "strike",
      "leftHit",
      "rightHit",
      "first",
      "second",
      "third",
      "signature",
      "finish",
      "aerial",
      "guard",
    ].includes(kind)
  ) {
    const strength =
      kind === "finish"
        ? 2
        : kind === "third" || kind === "signature"
          ? 1.45
          : 1;
    const n = a.createOscillator(),
      g = a.createGain();
    n.type = kind === "guard" ? "sine" : "triangle";
    n.frequency.setValueAtTime(
      kind === "guard" ? 940 : kind === "second" ? 366 : 185,
      t,
    );
    n.frequency.exponentialRampToValueAtTime(36, t + 0.137 * strength);
    g.gain.setValueAtTime(0.0023 * o.volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.155 * strength);
    n.connect(g).connect(a.destination);
    n.start(t);
    n.stop(t + 0.32);
  }
}

// Loop a quiet, filtered noise field. The wind, water, rain and fireworks use
// independent envelopes. Each fight owns its nodes and tears them down on exit.
export function ambience(o: Options, id: number) {
  if (!audio || o.mute || !o.volume) return;
  const a = audio,
    t = a.currentTime,
    rate = a.sampleRate;
  const [centre, width, strength, gust] = [
    [860, 1.2, 0.034, 0.26],
    [1180, 0.69, 0.045, 0.36],
    [300, 2.9, 0.04, 0.12],
    [595, 2.2, 0.059, 0.18],
    [1600, 0.5, 0.046, 0.19],
    [3350, 0.52, 0.066, 0.62],
    [450, 1.4, 0.041, 0.33],
    [730, 2.5, 0.063, 0.085],
  ][id];
  const buffer = a.createBuffer(1, rate * 5, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const sec = i / rate;
    const pass =
      id === 6
        ? 0.35 + 3 * Math.exp(-6 * ((sec + 1.6) % 2.5))
        : id === 5
          ? 0.74 + 0.23 * Math.random()
          : 0.8 + 0.18 * Math.sin((2 * Math.PI * sec) / 5);
    data[i] = (2 * Math.random() - 1) * pass;
  }
  const wind = a.createBufferSource(),
    filter = a.createBiquadFilter(),
    lfo = a.createOscillator(),
    depth = a.createGain(),
    g = a.createGain();
  wind.buffer = buffer;
  wind.loop = true;
  filter.type = "bandpass";
  filter.frequency.value = centre;
  filter.Q.value = width;
  depth.gain.value = centre * (id === 5 ? 0.08 : 0.31);
  lfo.frequency.value = gust;
  lfo.connect(depth).connect(filter.frequency);
  wind.connect(filter).connect(g).connect(a.destination);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime((strength * o.volume) / 100, t + 0.6);
  wind.start();
  lfo.start();
  return () => {
    const now = a.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setTargetAtTime(0, now, 0.024);
    wind.stop(now + 0.13);
    lfo.stop(now + 0.13);
  };
}