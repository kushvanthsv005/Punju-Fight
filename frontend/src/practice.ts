// Local-only mirror of backend/combat.py. Never submitted for ranking or coins.
import {
  items,
  roster,
  Kit,
  Control,
  Fighter,
  Snapshot,
  neutral,
} from "./game";
import { fighter, duel, stopped, signature } from "./combat";
export class Practice {
  state: Snapshot;
  plan = "approach";
  wait = 0;
  control = neutral();
  memory: { x: number; z: number; move: string }[] = [];
  constructor(
    name: string,
    kit: Kit,
    public level: number,
    public arena = 0,
  ) {
    const rival = {
      bird: roster[Math.floor(Math.random() * roster.length)].id,
    };
    const player = {
      ready: true,
      stake: 0,
      online: true,
      lag: 0,
      again: false,
    };
    this.state = {
      code: "",
      arena,
      id: "local",
      version: 0,
      pause: 0,
      frames: -150,
      state: "countdown",
      stake: 0,
      result: null,
      people: [
        { ...player, name, kit },
        {
          ...player,
          name: ["Easy", "Medium", "Hard"][level] + " AI",
          kit: rival,
        },
      ],
      f: [fighter(kit, 0), fighter(rival, 1)],
    };
  }
  think(a: Fighter, b: Fighter) {
    this.memory.push({ x: a.x, z: a.z, move: a.move });
    if (this.memory.length > [14, 8, 4][this.level]) this.memory.shift();
    if (--this.wait > 0) return;
    const old = this.memory[0],
      dx = old.x - b.x,
      dz = old.z - b.z,
      d = Math.max(0.01, Math.hypot(dx, dz)),
      chance = Math.random();
    this.wait = [19, 10, 5][this.level] + Math.floor(Math.random() * 4);
    const ready = (i: number) => !b.cd[i];
    if (b.sp < 17) this.plan = "recover";
    else if (d > 2.42) this.plan = "approach";
    else if (
      [
        "special",
        "attack",
        "ultimate",
        "combo",
        "left",
        "right",
        "jump",
      ].includes(old.move) &&
      chance < [0.13, 0.48, 0.75][this.level]
    )
      this.plan = ready(2) && chance < 0.22 ? "evade" : "guard";
    else if (Math.random() < [0.43, 0.22, 0.09][this.level])
      this.plan = "circle";
    else
      this.plan =
        ready(7) && b.meter === 100
          ? "ultimate"
          : ready(6) && b.meter >= 35 && chance < 0.42
            ? "boost"
            : ready(5) && b.sp >= 28 && chance > 0.82
              ? "combo"
              : ready(8) && b.sp >= 18 && chance > 0.51 && chance < 0.62
                ? "left"
                : ready(9) && b.sp >= 22 && chance > 0.64 && chance < 0.74
                  ? "right"
                  : ready(0) &&
                      ready(1) &&
                      b.sp >= 24 &&
                      chance > 0.41 &&
                      chance < 0.51
                    ? "air"
                    : ready(3) && b.sp >= signature(b.bird).cost && chance > 0.6
                      ? "burst"
                      : ready(0)
                        ? "strike"
                        : "guard";
    const x = dx / d,
      z = dz / d;
    const plans: Record<string, number[]> = {
      approach: [x, z, 0],
      circle: [-z, x, 0],
      evade: [-x, -z, 4],
      recover: [-0.5 * x, -0.5 * z, 0],
      guard: [0, 0, 16],
      burst: [x, z, 8],
      ultimate: [x, z, 128],
      boost: [x, z, 64],
      combo: [x, z, 32],
      strike: [x, z, 1],
      left: [x, z, 256],
      right: [x, z, 512],
      air: [x, z, 1024],
    };
    const [u, v, buttons] = plans[this.plan];
    this.control = {
      x: u,
      z: v,
      buttons,
      mode: b.sp < 36 ? 3 : b.hp < 35 ? 2 : chance < 0.31 ? 0 : 1,
    };
  }
  buffered = 0;
  tick(c: Control) {
    const s = this.state;
    if (!s.result && stopped(s.f[0])) {
      this.buffered |= c.buttons;
      duel(s.f, c, this.control);
      return { ...s };
    }
    if (!s.result && ++s.frames >= 0) {
      s.state = "active";
      const [a, b] = s.f;
      this.think(a, b);
      if (s.frames)
        duel(s.f, { ...c, buttons: c.buttons | this.buffered }, this.control);
      this.buffered = 0;
      if (Math.min(a.hp, b.hp) <= 0 || s.frames >= 1800) {
        s.state = "completed";
        s.result = {
          winner: a.hp === b.hp ? null : a.hp > b.hp ? 0 : 1,
          reason: s.frames >= 1800 ? "time" : "yield",
        };
      }
    }
    return { ...s };
  }
}
