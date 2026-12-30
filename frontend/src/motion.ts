import * as T from "three";
import { makeBird } from "./model";
import { Snapshot } from "./game";
import { signature } from "./combat";
const PI = Math.PI;
const smooth = (x: number) => T.MathUtils.smoothstep(x, 0, 1);
const bell = (x: number, width: number) => Math.exp(-Math.pow(x / width, 2));
const arc = (x: number) => 4 * x * (1 - x);
const blend = (a: number, b: number, k: number) => a + (b - a) * k;
// Pose in local bone space, with feet grounded separately from wing and head motion.
export function animate(
  m: ReturnType<typeof makeBird>,
  snap: Snapshot | undefined,
  index: number,
  t: number,
  dt: number,
  reduce: boolean,
  finishAge: number,
) {
  const f = snap?.f[index],
    id = Number(f?.bird.slice(1) || 0),
    sig = signature(f?.bird || "r0");
  const end = !!snap?.result,
    win = end && snap.result?.winner === index,
    lose = end && snap.result?.winner != null && !win;
  const age = (f?.age || 0) + (end ? finishAge * 30 : 0),
    action = end && finishAge > 0.34 ? "idle" : f?.move;
  const wave = reduce ? 0 : Math.sin(t * 3.06 + index),
    run = action === "run",
    block = action === "block";
  const frame = snap ? snap.frames + Math.max(0, finishAge) * 30 : t * 30;
  const step = Math.sin(frame * 0.49),
    jump = action === "jump" ? arc(Math.min(1, age / 20)) : 0;
  const dodge = action === "dodge" ? Math.sin(PI * Math.min(1, age / 10)) : 0;
  const land = f?.events.find((e) => e.kind === "land");
  const squash = land ? bell(17 - land.life + finishAge * 30, 3) : 0;
  const recoil =
    ((f?.recoil || 0) / 8) * (end ? Math.max(0, 1 - finishAge * 3) : 1);
  const respond = 1 - Math.exp(-dt * 25),
    carry = 1 - Math.exp(-dt * 15);
  const triumph = win ? smooth((finishAge - 0.23) * 2) : 0;
  const yieldPose = lose ? smooth(finishAge * 2) : 0;
  const flit = reduce ? 0.1 : 1;
  let pitch = 0,
    twist = 0,
    spin = 0,
    lift = jump * 1.09,
    sweep = 0,
    spread = jump,
    leg = 0,
    bow = 0;
  // Spring, extend one foot, then tuck before landing. Other leg folds back.
  const sideStrike = action === "left" ? 1 : action === "right" ? -1 : 0;
  const footPeak = sideStrike === 1 ? 7 : 10;
  const extend = sideStrike ? bell(age - footPeak, 3.3) : 0;
  if (sideStrike) {
    const legTime =
      age <= footPeak
        ? smooth(age / footPeak)
        : 1 - smooth((age - footPeak) / 9);
    lift = legTime * (sideStrike === 1 ? 0.51 : 0.68);
    pitch = 0.22 * extend - 0.09 * bell(age - 2, 1.6);
    spread = legTime * (1.05 + 0.25 * Math.cos(age * 0.81));
    sweep = 0.61 * extend;
    bow = -0.25 * extend;
    twist = sideStrike * 0.42 * extend;
  } else if (action === "attack" || (action === "jump" && f?.air)) {
    const peak = action === "attack" ? 5 : 10,
      drive = bell(age - peak, 3);
    pitch = -0.12 * drive + 0.096 * bell(age - peak + 4, 2);
    bow = -0.4 * drive;
    spread += 0.64 * drive;
    sweep = 0.5 * drive;
    leg = 0.65 * drive;
    lift += 0.15 * drive;
  } else if (action === "combo") {
    const one = bell(age - 5, 2.65),
      two = bell(age - 13, 3.25),
      three = bell(age - 23, 3.75);
    pitch = -0.14 * one + 0.1 * two - 0.07 * three;
    bow = -0.39 * one + 0.17 * two - 0.2 * three;
    twist = 0.58 * two - 0.21 * one;
    leg = 0.32 * one - 0.7 * two + 0.76 * three;
    spread = 0.39 * one + 0.93 * two + 1.09 * three;
    sweep = 0.64 * two + 0.3 * three;
    spin = Math.PI * 2 * smooth((age - 16) / 11);
    lift = 0.085 * one + 0.27 * two + 0.62 * three;
  } else if (action === "special" || action === "ultimate") {
    const ult = action === "ultimate",
      at = ult ? 15 : sig.wind;
    const u =
      age < at ? 0.5 * smooth(age / at) : 0.5 + 0.5 * smooth((age - at) / 11);
    const kick = Math.sin(PI * u),
      strike = bell(age - at, 3);
    spin =
      2 *
      PI *
      (ult ? (id % 2 ? -1 : 1) : sig.spin) *
      (Number.isInteger(sig.spin) || ult
        ? smooth((age - 1) / (at + 6))
        : kick * 0.56);
    pitch = sig.lean * kick * 0.51;
    bow = -strike * 0.35 + 0.27 * bell(age - at * 0.47, 3);
    lift = (ult ? 0.77 + 0.27 * sig.lift : sig.lift) * kick;
    leg = kick * (0.52 + 0.23 * Math.cos(id));
    sweep = kick * (0.38 + 0.14 * Math.sin(id));
    spread = kick * (1 + 0.31 * Math.sin(u * PI * (3 + (id % 4))));
    twist = kick * sig.lean;
  } else if (action === "boost") {
    spread = 1.15 * bell(age - 3, 3);
    pitch = 0.11 * spread;
  }
  const tilt = triumph * (0.09 + 0.07 * Math.sin(id * 1.7));
  pitch +=
    tilt -
    0.18 * yieldPose +
    0.17 * recoil -
    0.08 * Number(block) -
    0.09 * dodge;
  spread +=
    triumph * (0.83 + 0.16 * Math.sin(id) + flit * 0.26 * Math.cos(12 * t));
  const z =
    (run ? 0.059 * Math.abs(step) : 0) +
    wave * 0.013 -
    0.135 * Number(block) -
    0.14 * dodge -
    0.125 * squash -
    0.214 * yieldPose;
  m.spine.position.y = blend(m.spine.position.y, z, respond);
  m.root.position.y = blend(
    m.root.position.y,
    lift + recoil * 0.13 + flit * triumph * 0.11 * Math.abs(Math.sin(t * 4)),
    respond,
  );
  m.spine.rotation.z = blend(m.spine.rotation.z, pitch, respond);
  m.face.rotation.z = blend(
    m.face.rotation.z,
    bow + 0.036 * wave + 0.24 * recoil - 0.45 * yieldPose + 0.14 * triumph,
    respond,
  );
  m.face.rotation.y = blend(
    m.face.rotation.y,
    0.14 * twist + 0.18 * triumph * Math.cos(id),
    carry,
  );
  m.train.rotation.z = blend(
    m.train.rotation.z,
    0.043 * wave - 0.8 * pitch + 0.09 * spread - 0.21 * dodge,
    carry,
  );
  m.train.rotation.y = blend(
    m.train.rotation.y,
    twist * 0.31 + (run ? 0.105 * step : 0),
    carry,
  );
  // Blend shortest orientation back to the idle pose after a complete turn.
  const yaw = twist + spin * (reduce ? 0 : 1) + triumph * Math.cos(id) * 0.28;
  m.root.rotation.y +=
    Math.atan2(
      Math.sin(yaw - m.root.rotation.y),
      Math.cos(yaw - m.root.rotation.y),
    ) * respond;
  // Fold the tail fan when the spin brings it toward the other actor.
  const tuck = Math.max(0, -Math.cos(m.root.rotation.y));
  m.train.scale.x = blend(m.train.scale.x, 1 - 0.33 * tuck, respond);
  for (let j = 0; j < 2; j++) {
    const side = j ? -1 : 1,
      wing = m.wings[j],
      foot = m.feet[j];
    const phase = side * step;
    const front = sideStrike === side;
    foot.position.x = blend(
      foot.position.x,
      0.025 + (front ? 0.16 : -0.095) * extend,
      respond,
    );
    foot.rotation.x = blend(
      foot.rotation.x,
      (front ? -0.24 : 0.08) * side * extend,
      respond,
    );
    foot.rotation.z = blend(
      foot.rotation.z,
      (front ? 1.22 : -0.71) * extend +
        0.6 * jump +
        (run ? 0.52 * phase : 0) +
        (j === 0 ? leg : -leg * 0.49),
      respond,
    );
    foot.position.y = blend(
      foot.position.y,
      0.68 +
        (front ? 0.03 : 0.095) * extend +
        (run ? 0.075 * Math.max(0, phase) : 0),
      respond,
    );
    wing.rotation.x = blend(
      wing.rotation.x,
      side *
        (0.07 +
          0.023 * wave +
          Math.max(0, spread * (1 + flit * 0.23 * Math.cos(frame * 0.94))) +
          0.36 * Number(block) +
          dodge * 0.24 +
          recoil * 0.5),
      respond,
    );
    wing.rotation.z = blend(
      wing.rotation.z,
      -0.16 * Number(block) +
        sweep +
        0.28 * triumph +
        0.09 * Math.sin(id) * triumph +
        (run ? 0.086 * phase : 0),
      respond,
    );
    wing.rotation.y = blend(
      wing.rotation.y,
      -side * (spread * 0.19 + Number(block) * 0.28 + triumph * 0.12),
      carry,
    );
  }
}
