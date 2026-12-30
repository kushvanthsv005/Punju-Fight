// The server timestamps gameplay. The renderer only decorates the most recent events.
import * as T from "three";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { boosts, hues, signature } from "./combat";
import type { Snapshot, Options } from "./game";
const PI = Math.PI,
  tau = 2 * PI;
const white = new T.Color("#fffbd5"),
  amber = new T.Color("#ffb132");
const fade = (n: number) => Math.max(0, Math.min(1, n));

// One indexed draw for curved ribbons, lightning forks, shock rings and dark trails.
// Variable-width strokes share the same GPU buffers for the entire round.
class Strokes {
  xyz = new T.BufferAttribute(new Float32Array(2304 * 3), 3).setUsage(
    T.DynamicDrawUsage,
  );
  rgba = new T.BufferAttribute(new Float32Array(2304 * 4), 4).setUsage(
    T.DynamicDrawUsage,
  );
  mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  cursor = 0;
  constructor() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", this.xyz);
    g.setAttribute("tint", this.rgba);
    g.setAttribute(
      "band",
      new T.Float32BufferAttribute(
        Float32Array.from({ length: 2304 }, (_, i) => (i % 2 ? 1 : -1)),
        1,
      ),
    );
    const indices = [];
    for (let i = 0; i < 2302; i += 2)
      indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    g.setIndex(indices);
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: { shine: { value: 1 }, opacityScale: { value: 1 } },
        vertexShader: `attribute float band;
 attribute vec4 tint;
 varying float lateral;
 varying vec4 paint;
 void main(){
   lateral=band;
   paint=tint;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
        fragmentShader: `varying float lateral;
 varying vec4 paint;
 uniform float shine, opacityScale;
 void main(){
   float u=abs(lateral);
   float hot=(1.-smoothstep(.0,.22,u))*smoothstep(.08,.46,max(max(paint.r,paint.b),paint.g));
   vec3 rgb=mix(paint.rgb,vec3(1.),hot*.78*shine);
   float a=paint.a*(1.-smoothstep(.05,1.,u))*opacityScale;
   gl_FragColor=vec4(rgb,a);
   #include <colorspace_fragment>
 }`,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        toneMapped: false,
      }),
    );
    this.mesh.frustumCulled = false;
  }
  // Invisible pairs at each strip end disconnect consecutive strokes.
  point(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    c: T.Color,
    a: number,
  ) {
    if (this.cursor >= 2302) return;
    for (let i = -1; i <= 1; i += 2) {
      this.xyz.setXYZ(
        this.cursor,
        x + i * dx * 1.54,
        y + i * dy * 1.54,
        z + i * dz * 1.54,
      );
      this.rgba.setXYZW(this.cursor++, c.r, c.g, c.b, a);
    }
  }
  end() {
    this.mesh.geometry.setDrawRange(0, Math.max(0, this.cursor / 2 - 1) * 6);
    this.mesh.visible = !!this.cursor;
    if (this.cursor) {
      this.xyz.needsUpdate = true;
      this.rgba.needsUpdate = true;
    }
    this.cursor = 0;
  }
}
function pool(high: boolean) {
  const root = new T.Group(),
    trails = new Strokes();
  const sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
    high ? 72 : 30,
  );
  const shell = new T.Mesh(
    new T.SphereGeometry(1, 24, 14),
    new T.ShaderMaterial({
      uniforms: { tint: { value: new T.Color() }, strength: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying float edge; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); edge=1.-max(0.,dot(normalize(normalMatrix*normal),normalize(-p.xyz)));gl_Position=projectionMatrix*p;}",
      fragmentShader:
        "uniform vec3 tint;uniform float strength;varying float edge;void main(){gl_FragColor=vec4(tint, strength*(.035+.9*pow(edge,2.4)));\n#include <colorspace_fragment>\n}",
    }),
  );
  const glow = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { tint: { value: new T.Color() }, strength: { value: 0 } },
      vertexShader:
        "varying vec2 p;void main(){p=position.xy; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy;gl_Position=projectionMatrix*c;}",
      fragmentShader:
        "varying vec2 p;uniform vec3 tint;uniform float strength;void main(){float e=max(0.,1.-length(p));gl_FragColor=vec4(tint,strength*e*e);}",
    }),
  );
  sparks.frustumCulled = false;
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  sparks.setColorAt(0, white);
  root.add(trails.mesh, sparks, shell, glow);
  return {
    root,
    trails,
    sparks,
    shell,
    glow,
    dummy: new T.Object3D(),
    base: new T.Color(),
    edge: new T.Color(),
    mix: new T.Color(),
  };
}
export function Effects({
  snap: s,
  index: i,
  opts: o,
}: {
  snap: Snapshot;
  index: number;
  opts: Options;
}) {
  const high = o.quality === "High",
    batch = useMemo(() => pool(high), [high]);
  const ended = useRef(-1);
  useEffect(
    () => () => {
      for (const m of [
        batch.trails.mesh,
        batch.shell,
        batch.sparks,
        batch.glow,
      ]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      batch.sparks.dispose();
    },
    [batch],
  );
  useFrame(({ clock }) => {
    const { trails, sparks, shell, glow, dummy, base, edge, mix } = batch;
    const f = s.f[i],
      q = s.f[1 - i],
      sig = signature(f.bird);
    const endedNow = !!s.result;
    if (endedNow && ended.current < 0) ended.current = clock.elapsedTime;
    const tail = endedNow ? (clock.elapsedTime - ended.current) * 30 : 0;
    const t = (s.frames + tail) / 30,
      age = f.age + tail,
      move = f.move;
    const special = move === "special",
      ult = move === "ultimate",
      boost = move === "boost";
    const style = sig.style;
    const rank = Number(f.bird.slice(1));
    const tint = f.buff ? hues[boosts.indexOf(f.boost)] : sig.color;
    base.set(special || ult ? sig.color : tint);
    edge.set(sig.accent);
    if (ult) edge.lerp(amber, 0.59);
    const win = endedNow && s.result?.winner === i;
    const hit = f.events
      .slice()
      .reverse()
      .find((e) => e.kind === "impact" || e.kind === "clash");
    const attack = f.events
      .slice()
      .reverse()
      .find((e) =>
        [
          "strike",
          "first",
          "second",
          "third",
          "leftHit",
          "rightHit",
          "finish",
          "signature",
          "aerial",
          "blocked",
        ].includes(e.kind),
      );
    const elapsed = (e: typeof hit) => (e ? (18 - e.life + tail) / 18 : 2);
    const impact = elapsed(hit),
      contact = elapsed(attack);
    const power = o.intensity / 100,
      dim = o.dim ? 0.25 : 1;
    trails.mesh.material.uniforms.shine.value = o.dim ? 0 : power;
    trails.mesh.material.uniforms.opacityScale.value =
      (o.dim ? 0.47 : 1) * (0.57 + 0.43 * power);
    const vis = endedNow ? fade(1 - tail / 19) : 1;
    const amp = o.reduce ? 0.48 : 1,
      turn = o.reduce ? 0.25 : 1;
    const detail = high ? 32 : 19;
    const distance = Math.min(3.8, Math.hypot(f.x - q.x, f.z - q.z));
    const block = f.move === "block" || f.ward > 0 || f.boost === "shield";
    shell.visible = block && !endedNow;
    if (shell.visible) {
      shell.material.uniforms.tint.value.set(
        f.ward ? "#ffce39" : f.boost === "shield" ? hues[2] : "#4bddff",
      );
      shell.material.uniforms.strength.value = 0.66 + power * 0.3;
      shell.position.set(0.04, 1.04, 0);
      shell.scale.set(1.07, 1.2, 0.92);
    }
    glow.visible =
      !o.dim && (impact < 0.53 || contact < 0.46 || (boost && vis > 0));
    if (glow.visible) {
      glow.position.set(impact < 0.53 ? 0.52 : 0.9, 1.18, 0.16);
      glow.material.uniforms.tint.value.copy(impact < 0.53 ? amber : base);
      glow.material.uniforms.strength.value =
        power *
        vis *
        (boost ? 0.66 : 1.75 * fade(1 - Math.min(impact, contact) * 2));
    }
    function arc(
      x: number,
      y: number,
      r: number,
      start: number,
      angle: number,
      rise: number,
      w: number,
      color: T.Color,
      alpha: number,
      tilt = 0,
      flare = 0,
      flat = false,
    ) {
      if (alpha <= 0.004) return;
      for (let j = 0; j <= detail; j++) {
        const u = j / detail,
          a = start + angle * u,
          c = Math.cos(a),
          z = Math.sin(a),
          rr = r + flare * u;
        const k = w * Math.pow(Math.max(0, Math.sin(PI * u)), 0.6);
        trails.point(
          x + c * rr,
          y + rise * u + c * tilt,
          z * rr,
          flat ? k * c : 0,
          flat ? 0 : k,
          flat ? k * z : 0,
          color,
          j && j < detail ? alpha : 0,
        );
      }
    }
    function ray(
      x: number,
      y: number,
      tx: number,
      ty: number,
      z: number,
      color: T.Color,
      alpha: number,
      jag: number,
      width: number,
    ) {
      for (let j = 0; j <= 16; j++) {
        const u = j / 16,
          bend = Math.sin(PI * u) * Math.sin(4 * j + Math.floor(t * 19)) * jag;
        const h = j === 0 || j === 16 ? 0 : width * (1 - u * 0.6);
        trails.point(
          x + (tx - x) * u + bend,
          y + (ty - y) * u + bend * 0.68,
          z,
          h,
          (ty - y < 0 ? 1 : -1) * h,
          0,
          color,
          h ? alpha : 0,
        );
      }
    }
    if (((f.buff || f.ward) && vis > 0) || win) {
      const color = win ? amber : base;
      for (let j = 0; j < 3; j++)
        arc(
          0,
          0.08,
          0.78 + j * 0.035,
          t * turn * 3 + (j * tau) / 3,
          4.1,
          0.24 + j * 0.19,
          0.036,
          color,
          0.7 * amp,
        );
    }
    if (move === "left" || move === "right") {
      const side = move === "left" ? 1 : -1;
      const peak = side === 1 ? 7 : 10;
      const u = fade((age - peak + 6) / 9),
        strength = fade(1 - Math.abs(age - peak) / 8) * amp * vis;
      base.set(side === 1 ? "#16f5ff" : "#ff852d");
      for (let j = 0; j < 3; j++) {
        for (let n = 0; n <= detail; n++) {
          const k = n / detail,
            phi = (u - 0.78 + 0.78 * k) * 1.68;
          const width = Math.sin(PI * k) * (0.074 - j * 0.017);
          trails.point(
            0.16 + Math.cos(phi) * (0.94 + j * 0.13),
            0.99 + Math.sin(phi) * 0.71,
            side * (0.33 + j * 0.078),
            0,
            width,
            0,
            j === 1 ? white : base,
            strength * k * (n < detail ? 1 : 0),
          );
        }
      }
      if (age >= peak)
        arc(
          0.86,
          0.075,
          0.31 + (age - peak) * 0.16,
          0,
          tau,
          0,
          0.06,
          base,
          strength,
          0,
          0,
          true,
        );
    }
    if (impact < 0.7) {
      arc(
        0.1,
        0.045,
        0.36 + impact * 1.6,
        0,
        tau,
        0,
        0.058,
        hit?.kind === "clash" ? white : amber,
        fade(1 - impact * 1.5) * amp,
        0,
        0,
        true,
      );
    }
    if (
      attack &&
      contact < 0.58 &&
      ["first", "second", "third", "strike", "aerial"].includes(attack.kind)
    ) {
      const step = ["first", "second", "third"].indexOf(attack.kind),
        sign = step === 1 ? -1 : 1;
      const y = attack.kind === "aerial" ? 1.45 : 1.03;
      arc(
        0.32,
        y,
        0.91,
        -1.9 + contact * 2,
        4.1,
        sign * 0.72,
        0.083,
        step === 2 ? amber : step === 1 ? base : white,
        (1 - contact * 1.55) * amp,
        -0.47,
      );
    }
    if (
      (move === "dodge" ||
        ((special || ult) && ["dash", "surge", "comet"].includes(style))) &&
      vis
    ) {
      const dark = style === "dash" && special;
      for (let j = 0; j < 5; j++) {
        const y = 0.6 + 0.22 * j;
        ray(
          -0.22,
          y,
          -2.2 + 0.19 * j,
          y + 0.13,
          0.14 * (j - 2),
          dark && j % 2 === 0 ? mix.set("#190d2e") : j % 2 ? edge : base,
          0.74 * vis * amp,
          0.009,
          dark ? 0.108 : 0.044,
        );
      }
    }
    if ((special || ult || boost) && vis) {
      const wind = ult ? 15 : boost ? 4 : sig.wind,
        u = fade(age / wind),
        burst = fade((age - wind) / 12);
      const a = (1 - burst) * amp * vis,
        rot = turn * (t * 7 + rank * 0.71);
      const radius = 0.72 + u * 0.25 + burst * 0.34;
      const mult = ult ? 5 : 3;
      for (let j = 0; j < mult; j++) {
        const spin = rot + (j * tau) / mult;
        const color = j % 2 ? base : edge;
        if ((ult && j < 2) || (style === "bolt" && special)) {
          const dst = distance * fade((u - 0.48) * 2);
          ray(
            0.26,
            1.55,
            dst,
            1.07 + j * 0.08,
            0.23 * (j - 1),
            color,
            a,
            0.22,
            0.069,
          );
          ray(
            dst - 0.47,
            1.24,
            dst + 0.12,
            1.9 + j * 0.18,
            0.12 * j,
            color,
            a * 0.84,
            0.1,
            0.038,
          );
          if (j === 0)
            ray(dst + 1, 4.1, dst, 1.08, 0, base, a * u, 0.41, 0.076);
        }
        if (
          (ult && j < 2) ||
          boost ||
          ["flame", "flare", "pulse", "obsidian", "echo"].includes(style)
        ) {
          arc(
            0.1,
            0.11 + j * 0.17,
            0.52 + j * 0.19 + burst * 2.28,
            spin,
            tau,
            0,
            0.078,
            color,
            0.91 * a,
            0,
            0,
            true,
          );
          if (style === "flame" || style === "flare")
            arc(
              0,
              0.14,
              0.92,
              spin,
              1.96,
              1.67 + 0.32 * Math.sin(j * 4 + t * 4),
              0.129,
              color,
              0.86 * a,
              0,
              -0.44,
            );
        } else if (
          ["twister", "cyclone", "spiral", "storm", "prism"].includes(style)
        ) {
          const cc = style === "twister" && j === 2 ? amber : color;
          arc(
            0.08,
            0.16,
            0.44,
            spin,
            7 + (rank % 4),
            2.26,
            0.06 + j * 0.019,
            cc,
            0.91 * a,
            0.18,
            0.97,
          );
        } else if (
          ["frost", "divine", "eclipse", "rain", "rift", "dawn"].includes(style)
        ) {
          arc(
            0.08,
            0.92 + j * 0.11,
            radius,
            spin,
            5.76,
            0.13,
            0.048,
            color,
            a,
            Math.sin(j + rank) * 0.87,
          );
          if (style === "rain" || style === "rift")
            ray(
              0.83 + j * 0.42,
              3.1,
              0.42 + j * 0.42,
              0.21,
              0.06,
              color,
              a * u,
              0.025,
              0.052,
            );
        } else
          arc(
            0.04,
            0.61 + j * 0.32,
            radius,
            spin,
            4.9,
            0.6,
            0.052,
            color,
            0.9 * a,
            0.42,
          );
      }
      if (burst > 0)
        arc(
          0.74,
          0.12,
          0.48 + 2.26 * burst,
          rot,
          tau,
          0,
          0.07,
          edge,
          a,
          0,
          0,
          true,
        );
    }
    trails.end();
    // Pool bright, elongated sparks and broad tumbling feather flakes.
    const active =
      impact < 1 || contact < 1 || special || ult || boost || !!f.buff || win;
    const count =
      active && power > 0 && (!endedNow || win || tail < 18)
        ? Math.round((high ? 70 : 28) * amp * (0.36 + 0.64 * power))
        : 0;
    sparks.count = count;
    for (let j = 0; j < count; j++) {
      const seed = j * 2.39996,
        part = impact < 1 || contact < 1,
        phase = part ? Math.min(impact, contact) : (t * 1.28 + j * 0.387) % 1;
      const flake = j % 6 === 0,
        flight = 0.31 + (0.63 * (j % 9)) / 9;
      const dist =
        (part ? 0.19 + phase * (1.2 + flight) : 0.75 + phase * 0.49) * amp;
      const a = seed + t * turn * (part ? 0.31 : 2.27);
      const dy = part
        ? 1.16 + phase * (1.7 + flight * 1.7) - phase * phase * 4.36
        : 0.16 + phase * 2.22;
      dummy.position.set(
        (part ? 0.52 : 0.01) + Math.cos(a) * dist,
        Math.max(0.02, dy),
        Math.sin(a) * dist,
      );
      const k =
        (0.54 + 0.68 * power) * (part ? 1 - phase : Math.sin(PI * phase));
      dummy.scale.set(
        (flake ? 0.039 : 0.015) * k,
        (flake ? 0.128 : 0.081) * k,
        0.018 * k,
      );
      dummy.rotation.set(
        seed + t * turn * 3,
        seed,
        a + t * turn * (flake ? 4 : 1),
      );
      dummy.updateMatrix();
      sparks.setMatrixAt(j, dummy.matrix);
      sparks.setColorAt(
        j,
        flake ? white : part && impact < 1 ? amber : j % 2 ? base : edge,
      );
    }
    sparks.material.opacity = (0.48 + 0.48 * power) * dim;
    sparks.instanceMatrix.needsUpdate = true;
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
  });
  return <primitive object={batch.root} />;
}
