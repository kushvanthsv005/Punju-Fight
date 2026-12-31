// Offline rules. docs/check_parity.py compares this implementation with Python.
import data from "./catalog.json";
import specials from "./signatures.json";
import type { Control, Fighter, Kit } from "./game";
export type Signature = typeof specials.r0;
export const signature = (bird: string) =>
  (specials as Record<string, Signature>)[bird];
export const boosts = ["speed", "power", "shield", "stamina"];
export const hues = ["#44efff", "#ff6941", "#9890ff", "#87f58b"];
const verbs = [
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
];
export const locked: Record<string, number> = {
  attack: 12,
  jump: 21,
  dodge: 10,
  combo: 31,
  boost: 7,
  ultimate: 32,
  left: 18,
  right: 21,
};
export function duration(p: Fighter) {
  return p.move === "special"
    ? signature(p.bird).wind + 12
    : locked[p.move] || 0;
}
const velocity: Record<string, number> = {
  attack: 0.4,
  left: 0.46,
  right: 0.36,
  special: 0.32,
  block: 0.26,
  combo: 0.41,
  ultimate: 0.29,
};
export const costs = (p: Fighter) => [
  12,
  12,
  19,
  signature(p.bird).cost,
  1,
  28,
  0,
  0,
  18,
  22,
  24,
];
export const cooldowns = (p: Fighter) => [
  19,
  30,
  32,
  signature(p.bird).cd,
  0,
  81,
  300,
  360,
  42,
  51,
  30,
];
export const price = [0, 0, 0, 0, 0, 0, 35, 100, 0, 0, 0];

export type GearBonus = { power: number; armor: number; speed: number; regen: number };
const gearLimits: Record<"blade" | "guard" | "skin", Partial<GearBonus>> = {
  blade: { power: 1 }, guard: { armor: 1 }, skin: { speed: 0.12, regen: 1 },
};
export function gearBonus(kit: Kit, enabled = true): GearBonus {
  const bonus = { power: 0, armor: 0, speed: 0, regen: 0 };
  if (!enabled) return bonus;
  for (const slot of ["blade", "guard", "skin"] as const) {
    const id = kit[slot];
    const it = typeof id === "string" ? data.find(i => i.id === id && i.slot === slot) : undefined;
    if (!it) continue;
    const values = (it as { bonus?: Partial<GearBonus> }).bonus;
    for (const key of Object.keys(gearLimits[slot]) as (keyof GearBonus)[]) {
      const value = values?.[key];
      if (typeof value === "number" && Number.isFinite(value))
        bonus[key] += Math.min(gearLimits[slot][key]!, Math.max(0, value));
    }
  }
  return bonus;
}

export function fighter(kit: Kit, side: number, gearEnabled = true): Fighter {
  const bird = kit.bird!,
    [energy, speed, armor, power] = data.find((i) => i.id === bird)!.stats!;
  const gear = gearBonus(kit, gearEnabled);
  return {
    bird,
    x: side ? 2.4 : -2.4,
    z: 0,
    hp: 100,
    sp: 100,
    move: "idle",
    age: 0,
    speed: 3.6 + (speed - 75) * 0.035 + gear.speed,
    armor: (armor - 75) * 0.035 + gear.armor,
    power: (power - 75) * 0.05 + gear.power,
    regen: 18 + (energy - 75) * 0.24 + gear.regen,
    cd: Array(10).fill(0),
    flash: 0,
    hits: 0,
    blocks: 0,
    damage: 0,
    dx: 0,
    dz: 0,
    meter: 0,
    boost: "",
    buff: 0,
    ward: 0,
    air: false,
    chain: 0,
    window: 0,
    best: 0,
    recoil: 0,
    knock: 0,
    slow: 0,
    serial: 0,
    events: [],
  };
}
function emit(p: Fighter, kind: string, value = 0) {
  p.events.push({ id: ++p.serial, kind, value, life: 18 });
  if (p.events.length > 7) p.events.shift();
}
function charge(p: Fighter, value: number) {
  p.meter = Math.min(100, p.meter + value);
}
function clamp(p: Fighter) {
  const scale = Math.max(1, Math.hypot(p.x, p.z) / 5);
  p.x /= scale;
  p.z /= scale;
}
function advance(
  p: Fighter,
  { x, z, buttons, mode = 0 }: Control,
  ox: number,
  oz: number,
) {
  const n = Math.max(1, Math.hypot(x, z)),
    spec = signature(p.bird);
  x /= n;
  z /= n;
  p.events = p.events.filter((e) => --e.life > 0);
  p.cd = p.cd.map((c) => Math.max(0, c - 1));
  for (const k of ["flash", "window", "recoil", "ward", "buff"] as const)
    p[k] = Math.max(0, p[k] - 1);
  if (!p.buff) p.boost = "";
  if (!p.window) p.chain = 0;
  p.age++;
  if (
    p.move === "jump" &&
    p.age <= 7 &&
    buttons & 1 &&
    !p.air &&
    !p.cd[0] &&
    p.sp >= 12
  ) {
    p.air = true;
    p.cd[0] = 19;
    p.sp -= 12;
    emit(p, "air");
  }
  if (buttons & 1024 && !p.cd[0] && !p.cd[1] && p.sp >= 24) buttons |= 3;
  if (p.age >= duration(p)) {
    if (["jump", "left", "right"].includes(p.move)) emit(p, "land");
    p.move = x || z ? "run" : "idle";
    p.age = 0;
    p.air = false;
    const sp = costs(p),
      cd = cooldowns(p);
    for (const i of [2, 7, 6, 1, 3, 5, 8, 9, 0]) {
      if (
        !(buttons & (1 << i)) ||
        p.cd[i] ||
        p.sp < sp[i] ||
        p.meter < price[i]
      )
        continue;
      p.move = verbs[i];
      p.sp -= sp[i];
      p.cd[i] = cd[i];
      p.meter -= price[i];
      if (i === 6) {
        p.boost = boosts[mode];
        p.buff = 120;
      }
      if (i === 3 && spec.style === "divine") p.ward = 40;
      if (i === 1 && buttons & 1 && !p.cd[0] && p.sp >= 12) {
        p.air = true;
        p.sp -= 12;
        p.cd[0] = 19;
      }
      if (i === 2) {
        if (!x && !z) {
          const d = Math.max(0.01, Math.hypot(p.x - ox, p.z - oz));
          x = (p.x - ox) / d;
          z = (p.z - oz) / d;
        }
        p.dx = x;
        p.dz = z;
      }
      emit(p, p.move);
      break;
    }
    if (!duration(p) && buttons & 16 && p.sp >= 1) {
      p.move = "block";
      p.sp -= 0.55;
    }
  }
  const m = p.move;
  if (["idle", "run", "jump"].includes(m))
    p.sp = Math.min(100, p.sp + p.regen / 30);
  if (p.boost === "stamina") p.sp = Math.min(100, p.sp + 0.65);
  let v = p.speed * (velocity[m] || 1);
  if (p.boost === "speed") v *= 1.3;
  if (m === "dodge") {
    v = 7.5;
    x = p.dx;
    z = p.dz;
  }
  if (
    m === "special" &&
    ["dash", "surge"].includes(spec.style) &&
    p.age >= 2 &&
    p.age <= 6
  ) {
    const d = Math.max(0.01, Math.hypot(ox - p.x, oz - p.z));
    x = (ox - p.x) / d;
    z = (oz - p.z) / d;
    v = 7.2;
  }
  p.x += (x * v) / 30;
  p.z += (z * v) / 30;
  clamp(p);
}
type Hit = [number, number, number, string];
const chain: Record<number, Hit> = {
  5: [2.63, 6, 0.025, "first"],
  13: [2.75, 7, 0.034, "second"],
  23: [2.96, 11, 0.53, "third"],
};
function strike(p: Fighter): Hit | undefined {
  const { move, age } = p,
    s = signature(p.bird);
  if (move === "left" && age === 7) return [2.79, 14, 0.48, "leftHit"];
  if (move === "right" && age === 10) return [2.91, 17, 0.69, "rightHit"];
  if (move === "attack" && age === 5) return [2.55, 11, 0.24, "strike"];
  if (move === "jump" && p.air && age === 10) return [2.88, 15, 0.41, "aerial"];
  if (move === "special" && age === s.wind)
    return [s.reach, s.damage, 0.59, "signature"];
  if (move === "ultimate" && age === 15) return [3.65, 32, 1.04, "finish"];
  if (move === "combo") return chain[age];
}
export const stopped = (p: Fighter) => [12, 11, 9, 8, 6, 4].includes(p.slow);
export function duel([a, b]: Fighter[], c: Control, d: Control) {
  if (a.slow > 0) {
    const freeze = stopped(a);
    a.slow--;
    b.slow--;
    if (freeze) return false;
  }
  const ax = a.x,
    az = a.z;
  advance(a, c, b.x, b.z);
  advance(b, d, ax, az);
  const dist = Math.hypot(b.x - a.x, b.z - a.z),
    x = dist ? (b.x - a.x) / dist : 1,
    z = dist ? (b.z - a.z) / dist : 0;
  if (
    dist <= 2.95 &&
    [a, b].every((p) => p.air && p.age >= 7 && p.age <= 10) &&
    Math.max(a.age, b.age) === 10
  )
    for (const p of [a, b]) {
      p.air = false;
      p.knock = 0.62;
      p.recoil = 8;
      charge(p, 14);
      emit(p, "clash");
    }
  for (const [p, q] of [
    [a, b],
    [b, a],
  ]) {
    const contact = strike(p);
    if (!contact) continue;
    let [reach, damage, push, effect] = contact;
    if (
      dist > reach ||
      q.move === "dodge" ||
      (q.move === "jump" && q.age >= 3 && q.age <= 15 && effect !== "aerial")
    ) {
      emit(p, "miss");
      continue;
    }
    const block = q.move === "block";
    let amount = damage + p.power - q.armor;
    if (p.boost === "power") amount *= 1.22;
    if (q.boost === "shield" || q.ward) amount *= 0.6;
    if (block) {
      amount *= 0.2;
      q.sp = Math.max(0, q.sp - 9);
      q.blocks++;
      charge(q, 13);
      push *= 0.24;
      p.chain = 0;
      emit(q, "guard");
    } else {
      p.chain++;
      p.window = 34;
      p.best = Math.max(p.best, p.chain);
      if (effect !== "finish")
        charge(p, ["first", "second"].includes(effect) ? 12 : 21);
      charge(q, 7);
      if (effect === "finish") a.slow = b.slow = 12;
    }
    amount = Math.min(q.hp, Math.max(1, Math.round(amount)));
    q.hp -= amount;
    q.flash = 6;
    q.recoil = 8;
    q.knock = push;
    p.damage += amount;
    p.hits++;
    emit(p, block ? "blocked" : effect, amount);
    emit(q, "impact", amount);
  }
  for (const p of [a, b]) {
    const sign = p === a ? -1 : 1;
    p.x += x * sign * p.knock * 0.34;
    p.z += z * sign * p.knock * 0.34;
    p.knock *= 0.66;
    clamp(p);
  }
  for (let i = 0; i < 5; i++) {
    const spread = (2.13 - Math.hypot(a.x - b.x, a.z - b.z)) / 2;
    if (spread <= 0.0001) break;
    a.x -= spread * x;
    a.z -= spread * z;
    b.x += spread * x;
    b.z += spread * z;
    clamp(a);
    clamp(b);
  }
  return true;
}