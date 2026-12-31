// Local, score-free guided practice. Reuses exactly the normal game controls
// and duel rules; assistance is confined to this tutorial instance.
import { fighter, duel, stopped } from "./combat";
import type { Control, Kit, Snapshot } from "./game";

export const tutorialSteps = [
  ["Move", "Move with the joystick or WASD / arrows.", "కదలిక", "జాయ్‌స్టిక్ లేదా WASD / బాణాలతో కదలండి."],
  ["Attack", "Get close and land one Attack on the practice dummy.", "దాడి", "దగ్గరగా వెళ్లి సాధన పుంజుపై Attack నొక్కండి."],
  ["Block", "Hold Block while the dummy approaches and attacks.", "రక్షణ", "సాధన పుంజు దగ్గరకు వస్తే Block పట్టుకోండి."],
  ["Dodge", "Press Dodge to move away quickly.", "డాడ్జ్", "వేగంగా పక్కకు కదలడానికి Dodge నొక్కండి."],
  ["Combo", "Press Combo near the dummy to perform a sequence.", "కాంబో", "దగ్గరగా వెళ్లి Combo నొక్కండి."],
  ["Boost type", "Cycle the boost selector: Speed, Power, Shield, Stamina.", "బూస్ట్ రకం", "బూస్ట్ సెలెక్టర్‌ను మార్చండి: వేగం, దాడి, రక్షణ, సత్తువ."],
  ["Boost", "35% demo charge is ready. Press Boost to activate your selection.", "బూస్ట్", "35% సాధన శక్తి సిద్ధం. Boost నొక్కండి."],
  ["Charge Ultimate", "Land an Attack to fill the purple meter to 100%.", "అల్టిమేట్ శక్తి", "దాడితో ఊదా శక్తిని 100% నింపండి."],
  ["Ultimate", "Your meter is full. Press Ultimate to use the special move.", "అల్టిమేట్", "శక్తి నిండింది. Ultimate నొక్కండి."],
] as const;

export type TutorialProgress = { index: number; total: number; skipped: number; complete: boolean; success: boolean };
let nextId = 0;
const empty = (): Control => ({x: 0, z: 0, buttons: 0});

export class Tutorial {
  state: Snapshot;
  index = 0;
  skipped = 0;
  success = false;
  complete = false;
  private hold = 0;
  private baseHits = 0;
  private baseBlocks = 0;
  private baseX = 0;
  private baseZ = 0;
  private baseMode: number | undefined;
  private buffered = 0;

  constructor(name: string, kit: Kit, arena = 0) {
    const dummy = {bird: "r0"};
    const player = {ready: true, stake: 0, online: true, lag: 0, again: false};
    this.state = {
      id: "tutorial-" + (++nextId), code: "", version: 0, pause: 0, stake: 0,
      frames: 1, arena, state: "active", result: null,
      people: [{...player, name, kit}, {...player, name: "Training dummy", kit: dummy}],
      f: [fighter(kit, 0), fighter(dummy, 1)],
    };
    this.prepare();
  }

  progress(): TutorialProgress {
    return {index: this.index, total: tutorialSteps.length, skipped: this.skipped, complete: this.complete, success: this.success};
  }

  private prepare() {
    const [a, b] = this.state.f;
    // Restore only tutorial health/cooldowns. Normal Practice is unmodified.
    for (const f of [a,b]) {
      f.hp = f.sp = 100;
      f.move = "idle"; f.age = 12; f.air = false;
      f.cd.fill(0); f.buff = f.ward = f.recoil = f.knock = f.slow = 0;
      f.boost = ""; f.chain = f.window = 0; f.dx = f.dz = 0;
    }
    a.x = this.index === 0 ? -2.4 : -0.85;
    b.x = this.index === 0 ? 2.4 : 0.85;
    a.z = b.z = 0;
    this.baseX = a.x; this.baseZ = a.z;
    this.baseHits = a.hits; this.baseBlocks = a.blocks;
    this.baseMode = undefined;
    // Training-only demonstration charge: 35% for boost, 79% for earning
    // the final 21% from a successful regular hit, 100% for Ultimate.
    if (this.index === 6) a.meter = 35;
    if (this.index === 7) a.meter = 79;
    if (this.index === 8) a.meter = 100;
    this.hold = 0; this.success = false; this.buffered = 0;
  }

  private advance() {
    if (++this.index >= tutorialSteps.length) {
      this.complete = true;
      this.success = false;
      return;
    }
    this.prepare();
  }

  skip() {
    if (this.complete) return;
    // A step already passed is not recorded as a skip.
    if (!this.success) this.skipped++;
    this.advance();
  }

  tick(c: Control): Snapshot {
    const s = this.state;
    if (this.complete) return {...s};
    const [a,b] = s.f;
    // Dummy and player cannot finish a match or lose anything here.
    a.hp = b.hp = 100;
    s.frames++;
    const input = {...c, buttons: c.buttons | this.buffered};
    if (stopped(a)) this.buffered = input.buttons;
    else this.buffered = 0;
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    let enemy = empty();
    if (this.index === 2 && !this.success) {
      // The dummy patiently closes range for a real block event.
      enemy = d > 1.9 ? { x:(a.x-b.x)/d, z:(a.z-b.z)/d, buttons:0 } :
        {x:0,z:0,buttons:1};
    } else if ([1,4,7,8].includes(this.index) && d > 2.15 && !this.success) {
      enemy = {x:(a.x-b.x)/d,z:(a.z-b.z)/d,buttons:0};
    }
    duel(s.f,input,enemy);
    if (this.success) {
      if (--this.hold <= 0) this.advance();
      return {...s};
    }
    const mode = c.mode ?? 0;
    if (this.baseMode === undefined) this.baseMode = mode;
    const achieved = [
      Math.hypot(a.x-this.baseX,a.z-this.baseZ)>=0.8,
      a.hits>this.baseHits && a.move==="attack",
      a.blocks>this.baseBlocks,
      a.move==="dodge",
      a.move==="combo",
      mode !== this.baseMode,
      !!a.buff && !!a.boost && a.meter < 35,
      a.meter>=100 && a.hits>this.baseHits,
      a.move==="ultimate" && a.meter<100,
    ][this.index];
    if (achieved) {
      this.success=true;
      // Let the action finish visibly before the next prompted step.
      this.hold=this.index===4 || this.index===8 ? 33 : 18;
    }
    return {...s};
  }
}