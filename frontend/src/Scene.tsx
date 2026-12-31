import * as T from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { dispose, makeBird } from "./model";
import { Kit, Snapshot, Options } from "./game";
import { Effects } from "./Effects";
import { landscape, stages } from "./landscape";
import { Weather } from "./Weather";
import { animate } from "./motion";
const tau = Math.PI * 2;
function groundTexture(id: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 1536;
  const g = c.getContext("2d")!;
  g.fillStyle = stages[id][6];
  g.fillRect(0, 0, 1536, 1536);
  let seed = 41;
  const rnd = () =>
    (seed = (Math.imul(1103515245, seed) + 12345) >>> 0) / 4294967296;
  for (let j = 0; j < 2; j++) {
    const size = [45, 14, 4, 1.6][j];
    for (let i = 0; i < [2100, 4500][j]; i++) {
      g.fillStyle = rnd() > 0.5 ? "#ffe4a6" : "#572e21";
      g.globalAlpha = 0.035 + rnd() * (0.06 + 0.024 * j);
      const x = rnd() * 1536,
        y = rnd() * 1536;
      g.beginPath();
      g.ellipse(x, y, size * rnd(), size * rnd(), rnd() * tau, 0, tau);
      g.fill();
    }
  }
  const img = g.getImageData(0, 0, c.width, c.height);
  for (let k = 0; k < img.data.length; k += 4) {
    const n = (rnd() - 0.5) * 38;
    img.data[k] += n;
    img.data[k + 1] += n;
    img.data[k + 2] += n;
  }
  g.putImageData(img, 0, 0);
  if ([2, 5, 6, 7].includes(id)) {
    g.globalAlpha = 0.32;
    g.lineWidth = 4;
    for (let row = 0; row < 20; row++) {
      for (let col = -1; col < 14; col++) {
        const x = col * 128 + (row % 2) * 64;
        g.strokeStyle = "#2b1931";
        g.strokeRect(x, row * 80, 128, 80);
        g.strokeStyle = "#eedbbe";
        g.strokeRect(x + 3, row * 80 + 3, 122, 74);
      }
    }
  }
  if (id === 5) {
    g.globalAlpha = 0.11;
    g.fillStyle = "#b4edfa";
    for (let i = 0; i < 50; i++) {
      g.beginPath();
      g.ellipse(rnd() * 1536, rnd() * 1536, rnd() * 168, rnd() * 41, 0, 0, tau);
      g.fill();
    }
  }
  g.globalAlpha = 0.8;
  g.translate(768, 768);
  const circle = (r: number, w: number, color: string) => {
    g.beginPath();
    g.arc(0, 0, r, 0, tau);
    g.lineWidth = w;
    g.strokeStyle = color;
    g.stroke();
  };
  circle(576, 25, stages[id][3]);
  circle(551, 5, "#fff0b9");
  circle(600, 5, "#fff0b9");
  for (let j = 0; j < 144; j++) {
    g.rotate(tau / 144);
    g.fillStyle = j % 2 ? "#ffffe4" : "#fcbd47";
    g.fillRect(-4, 568, 9, 14);
  }
  function rangoli(x: number, y: number, scale: number) {
    g.save();
    g.translate(x, y);
    g.scale(scale, scale);
    for (let j = 0; j < 16; j++) {
      g.rotate(tau / 16);
      g.beginPath();
      g.moveTo(0, 29);
      g.quadraticCurveTo(57, 96, 0, 153);
      g.quadraticCurveTo(-57, 96, 0, 29);
      g.fillStyle = j % 2 ? stages[id][3] : id === 0 ? "#c54b37" : "#383556";
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = "#fff5cd";
      g.stroke();
      g.beginPath();
      g.arc(0, 123, 6, 0, tau);
      g.fillStyle = "#ffefbc";
      g.fill();
      g.beginPath();
      g.arc(0, 178, 4, 0, tau);
      g.fill();
    }
    circle(44, 21, "#21757a");
    circle(54, 4, "#fff8cf");
    circle(27, 8, "#ffcd4a");
    circle(178, 2, "#ffefde");
    g.restore();
  }
  g.globalAlpha = 0.52;
  g.rotate(id * 0.12);
  rangoli(0, 0, id === 0 ? 1.14 : 0.94);
  if (id !== 0) {
    circle(242, 6, stages[id][3]);
    circle(264, 2, "#ffe696");
    for (let j = 0; j < 32; j++) {
      g.rotate(tau / 32);
      g.fillStyle = stages[id][3];
      g.fillRect(-4, 232, 8, 17);
    }
  }
  for (let j = 0; j < 12; j++) {
    g.rotate(tau / 12);
    rangoli(0, 493, 0.28);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function setDress(id: number) {
  const root = new T.Group();
  const pieces: T.BufferGeometry[] = [];
  const add = (g: T.BufferGeometry, color: string) => {
    const b = g.index ? g.toNonIndexed() : g;
    const a = new T.Color(color),
      attr = b.getAttribute("position"),
      rgb = [];
    for (let i = 0; i < attr.count; i++) rgb.push(a.r, a.g, a.b);
    b.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
    b.deleteAttribute("uv");
    b.computeVertexNormals();
    pieces.push(b);
  };
  const rod = (a: T.Vector3, b: T.Vector3, r: number, c: string) => {
    const d = b.clone().sub(a),
      p = a.clone().lerp(b, 0.5);
    add(
      new T.CylinderGeometry(r, r, d.length(), 8)
        .applyQuaternion(
          new T.Quaternion().setFromUnitVectors(
            new T.Vector3(0, 1, 0),
            d.normalize(),
          ),
        )
        .translate(p.x, p.y, p.z),
      c,
    );
  };
  const at = (i: number, y: number, r = 6.35) =>
    new T.Vector3(
      Math.cos((i * tau) / 40) * r,
      y,
      Math.sin((i * tau) / 40) * r,
    );
  if ([0, 1, 4, 5, 6].includes(id))
    for (let i = 0; i < 40; i++) {
      const front = at(i, 0).z > 2.3;
      const h = front ? 0.32 : 1;
      rod(at(i, -0.1), at(i, h * 1.23), 0.066, "#b06b2e");
      for (const y of [0.45, 1]) {
        rod(at(i, y * h), at(i + 1, y * h), 0.049, "#da9b4a");
        rod(at(i, y * h - 0.067), at(i, y * h + 0.067), 0.078, "#674327");
      }
      if (id === 0 && i >= 20 && i % 5 === 0) {
        rod(at(i, 0, 7), at(i, 4.3, 7), 0.055, "#965634");
        const p = (j: number) =>
          at(i, 4.29 - 0.52 * Math.sin((j * Math.PI) / 12), 7).lerp(
            at(i + 5, 4.29 - 0.52 * Math.sin((j * Math.PI) / 12), 7),
            j / 12,
          );
        for (let j = 0; j < 12; j++) {
          const a = p(j),
            b = p(j + 1),
            d = a.clone().lerp(b, 0.5);
          d.y -= 0.45;
          rod(a, b, 0.012, "#703923");
          add(
            new T.BufferGeometry().setFromPoints([a, b, d]),
            ["#b31623", "#ffb520", "#107573", "#f8db98", "#e84221"][j % 5],
          );
        }
      }
    }
  if (pieces.length) {
    const fence = new T.Mesh(
      mergeGeometries(pieces),
      new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true }),
    );
    fence.castShadow = true;
    root.add(fence);
  }
  const sand = groundTexture(id);
  const floor = new T.Mesh(
    new T.CircleGeometry(7.68, 96),
    new T.MeshStandardMaterial({
      map: sand,
      roughness: id === 5 ? 0.22 : 1,
      metalness: id === 5 ? 0.24 : 0,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);
  landscape(root, id);
  if (id !== 0) return root;
  const village = new T.Texture(villageImage);
  village.needsUpdate = true;
  village.colorSpace = T.SRGBColorSpace;
  const matte = new T.Mesh(
    new T.PlaneGeometry(43, 18.5),
    new T.MeshBasicMaterial({ map: village, toneMapped: false }),
  );
  matte.position.set(0, 5.68, -11);
  root.add(matte);
  const farSand = sand.clone();
  farSand.repeat.set(0.115, 0.115);
  farSand.wrapS = farSand.wrapT = T.RepeatWrapping;
  const bank = new T.Mesh(
    new T.PlaneGeometry(70, 70),
    new T.MeshStandardMaterial({ map: farSand, color: "#ffdbb7" }),
  );
  bank.rotation.x = -Math.PI / 2;
  bank.position.y = -0.06;
  root.add(bank);
  return root;
}
function Kites({ reduce }: { reduce: boolean }) {
  const g = useRef<T.Group>(null!);
  useFrame(({ clock }) => {
    if (!reduce)
      g.current.children.forEach((o, j) => {
        const t = clock.elapsedTime * 0.62 + j * 1.81;
        o.rotation.z = 0.78 + Math.sin(t) * 0.18;
        o.position.y = 4.1 + (j % 3) * 0.41 + 0.27 * Math.sin(t * 0.67);
      });
  });
  return (
    <group ref={g}>
      {["#ed3434", "#178797", "#ffae19", "#8e2249", "#277a9c"].map(
        (color, j) => (
          <group
            key={j}
            position={[-6 + j * 3, 4.4, -8.1 + (j % 2)]}
            rotation-z={0.78}
          >
            <mesh>
              <planeGeometry args={[0.45, 0.45]} />
              <meshBasicMaterial color={color} side={T.DoubleSide} />
            </mesh>
            <mesh position={[-0.41, -0.41, 0]} rotation-z={-0.785}>
              <planeGeometry args={[0.05, 0.49]} />
              <meshBasicMaterial color={color} />
            </mesh>
            <mesh position-z={0.01} rotation-z={0.785}>
              <planeGeometry args={[0.019, 0.64]} />
              <meshBasicMaterial color="#ffe5a0" />
            </mesh>
          </group>
        ),
      )}
    </group>
  );
}
const villageImage = new Image();
const assets = new Map<number, { root: T.Group; refs: number }>();
// Only generate chosen environments. Keep two recently used scenes warm for the face-off.
export async function warm(id: number) {
  if (id === 0) {
    if (!villageImage.src) villageImage.src = "/village.webp";
    await villageImage.decode();
  }
  if (!assets.has(id)) {
    for (const [key, entry] of assets)
      if (!entry.refs && assets.size >= 2) {
        dispose(entry.root);
        assets.delete(key);
      }
    assets.set(id, { root: setDress(id), refs: 0 });
  }
}
export async function retainArena(id: number) {
  await warm(id);
  const entry = assets.get(id)!;
  entry.refs++;
  return () => {
    entry.refs--;
  };
}
function Dressing({ id, onLoad }: { id: number; onLoad?: () => void }) {
  const [stage, set] = useState<T.Group>();
  const load = useRef(onLoad);
  load.current = onLoad;
  useEffect(() => {
    let disposed = false,
      entry: { root: T.Group; refs: number } | undefined;
    warm(id)
      .then(() => {
        if (disposed) return;
        entry = assets.get(id)!;
        entry.refs++;
        set(entry.root.clone());
      })
      .catch(() => {
        if (!disposed) console.error("Arena asset failed", id);
      });
    return () => {
      disposed = true;
      if (entry) entry.refs--;
    };
  }, [id]);
  useEffect(() => {
    if (!stage) return;
    const n = requestAnimationFrame(() => load.current?.());
    return () => cancelAnimationFrame(n);
  }, [stage]);
  return stage ? <primitive object={stage} dispose={null} /> : null;
}
function Sun({ high, id = 0 }: { high: boolean; id?: number }) {
  const night = id === 6;
  return (
    <>
      <hemisphereLight
        args={[
          [
            "#fffbec",
            "#cdeeff",
            "#ffdfc7",
            "#ffddbc",
            "#d8ffcd",
            "#b6ceff",
            "#acafff",
            "#d6e6ff",
          ][id],
          "#e2ada7",
          night ? 0.93 : 1.53,
        ]}
      />
      <directionalLight
        position={[4, 6, 4]}
        color={night ? "#fd92c8" : id === 5 ? "#d1faff" : "#fff5e6"}
        intensity={night ? 1.97 : 1.34}
      />
      <directionalLight
        position={[-6, id === 3 ? 3 : 7, -4]}
        castShadow={high}
        color={stages[id][3]}
        intensity={id === 5 ? 1.8 : 2.68}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-normalBias={0.025}
      />
    </>
  );
}
function Venue({
  id,
  opts,
  onLoad,
}: {
  id: number;
  opts: Options;
  onLoad?: () => void;
}) {
  return (
    <>
      <color attach="background" args={[stages[id][4]]} />
      <fog
        attach="fog"
        args={[
          stages[id][4],
          id === 4 || id === 5 ? 10 : 17,
          id === 4 ? 29 : id === 5 ? 35 : 55,
        ]}
      />
      <Dressing key={id} id={id} onLoad={onLoad} />
      {!id && <Kites reduce={opts.reduce} />}
      <Weather
        id={id}
        high={opts.quality === "High"}
        reduce={opts.reduce}
        dim={opts.dim}
      />
    </>
  );
}
function Fly({
  angle,
  reduce,
}: {
  angle: React.MutableRefObject<number>;
  reduce: boolean;
}) {
  useFrame(({ clock, camera }) => {
    const a =
      angle.current + (reduce ? 0 : Math.sin(clock.elapsedTime * 0.31) * 0.14);
    camera.position.set(10 * Math.sin(a), 3.12, 10 * Math.cos(a));
    camera.lookAt(0, 1.32, -0.65);
  });
  return null;
}
export function Panorama({
  id,
  opts,
  onLoad,
  still = false,
}: {
  id: number;
  opts: Options;
  onLoad?: () => void;
  still?: boolean;
}) {
  const axis = useRef(0),
    last = useRef(0);
  return (
    <div
      className="panorama"
      data-arena={id}
      style={{ height: "100%", width: "100%", touchAction: "pan-y" }}
      onPointerDown={(e) => {
        last.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          axis.current = T.MathUtils.clamp(
            axis.current + (e.clientX - last.current) * 0.004,
            -0.54,
            0.54,
          );
          last.current = e.clientX;
        }
      }}
    >
      <Canvas
        dpr={1}
        camera={{ fov: 43, far: 105 }}
        gl={{ antialias: still, toneMapping: T.NoToneMapping }}
        shadows={still}
      >
        <Fly angle={axis} reduce={opts.reduce || still} />
        <Sun high={still} id={id} />
        <Venue id={id} opts={opts} onLoad={onLoad} />
      </Canvas>
    </div>
  );
}
function Actor({
  kit,
  snap,
  index,
  turn,
  opts,
  mine,
}: {
  kit: Kit;
  snap?: Snapshot;
  index: number;
  turn?: React.MutableRefObject<number>;
  opts: Options;
  mine?: boolean;
}) {
  const reduce = opts.reduce;
  const ending = useRef(-1);
  const key = JSON.stringify(kit);
  const m = useMemo(
    () => makeBird(kit, opts.quality === "Low"),
    [key, opts.quality],
  );
  const anchor = useRef<T.Group>(null!),
    halo = useRef<T.Mesh>(null!),
    dust = useRef<T.Points>(null!);
  const start = useRef(-1);
  const points = useMemo(
    () =>
      new T.BufferGeometry().setAttribute(
        "position",
        new T.Float32BufferAttribute(new Float32Array(36 * 3), 3),
      ),
    [],
  );
  useEffect(() => () => dispose(m.root), [m]);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime,
      f = snap?.f[index],
      r = snap?.f[1 - index],
      a = anchor.current;
    const over = snap?.state === "completed";
    if (!over) ending.current = -1;
    if (over && ending.current < 0) ending.current = t;
    const finishAge = over ? t - ending.current : 0;
    const run = f?.move === "run",
      dodge = f?.move === "dodge",
      hit = !!f?.flash;
    const dustLand = f?.events.some((e) => e.kind === "land" && e.life > 11);
    if (start.current < 0) {
      start.current = t;
      a.position.set(f?.x || 0, 0, f?.z || 0);
    }
    const mix = 1 - Math.exp(-Math.min(dt, 0.13) * 23);
    if (f && r) {
      const glide = over
        ? finishAge < 0.25
          ? 0
          : 1 - Math.exp(-dt * 2.8)
        : mix;
      a.position.x = T.MathUtils.lerp(
        a.position.x,
        over ? (index ? 1.92 : -1.92) : f.x,
        glide,
      );
      a.position.z = T.MathUtils.lerp(a.position.z, over ? 0 : f.z, glide);
      const facing = over
        ? index
          ? Math.PI + 0.2
          : -0.2
        : Math.atan2(f.z - r.z, r.x - f.x);
      a.rotation.y +=
        Math.atan2(
          Math.sin(facing - a.rotation.y),
          Math.cos(facing - a.rotation.y),
        ) * (over ? glide : mix);
    } else
      a.rotation.y =
        (turn?.current || 0) - 0.24 + (reduce ? 0 : 0.12 * Math.sin(t * 0.7));
    animate(m, snap, index, t, dt, reduce, finishAge);
    halo.current.visible = !!snap || t - start.current < 0.65;
    halo.current.scale.setScalar(snap ? 1 : 1 + (t - start.current) * 0.65);
    const puff = dust.current;
    puff.visible =
      !over && !reduce && !!snap && (run || dodge || hit || !!dustLand);
    if (puff.visible) {
      const attr = points.getAttribute("position");
      for (let j = 0; j < 36; j++) {
        const u = (j * 0.639 + t * 2) % 1;
        attr.setXYZ(
          j,
          Math.cos(j * 7.1) * u * 0.83,
          u * (hit ? 1.53 : 0.41),
          Math.sin(j * 7.1) * 0.7 * u,
        );
      }
      attr.needsUpdate = true;
    }
  });
  const f = snap?.f[index];
  return (
    <group ref={anchor}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.012} scale={[1, 0.51, 1]}>
        <circleGeometry args={[0.87, 40]} />
        <meshBasicMaterial
          color="#1d0d0b"
          opacity={0.32}
          transparent
          depthWrite={false}
        />
      </mesh>
      <mesh ref={halo} rotation-x={-Math.PI / 2} position-y={0.023}>
        <ringGeometry args={[0.81, 0.851, 48]} />
        <meshBasicMaterial
          color={!snap ? "#ffc55e" : mine ? "#32ffff" : "#ff572f"}
          transparent
          opacity={0.88}
        />
      </mesh>
      <primitive object={m.root} />
      {snap && <Effects snap={snap} index={index} opts={opts} />}
      <points ref={dust} geometry={points} frustumCulled={false}>
        <pointsMaterial
          color="#ffdfaf"
          size={0.061}
          transparent
          opacity={0.59}
          depthWrite={false}
        />
      </points>
    </group>
  );
}
function Rig({ snap, opts }: { snap?: Snapshot; opts: Options }) {
  const reduce = opts.reduce;
  const kick = useRef(0),
    endTime = useRef(0),
    completedAt = useRef(-1);
  const at = useRef(new T.Vector3()),
    fresh = useRef(true);
  useFrame(({ camera, size, clock, scene }, dt) => {
    const aspect = size.width / size.height;
    const over = snap?.state === "completed";
    // Keep looking at the contact for the same beat the actors hold their poses.
    // Only travel to the podium after the yield animation begins.
    if (over && completedAt.current < 0)
      completedAt.current = clock.elapsedTime;
    endTime.current = over ? clock.elapsedTime - completedAt.current : 0;
    const podium = over && endTime.current >= 0.25;
    const [a, b] = podium
        ? [
            { x: -1.92, z: 0 },
            { x: 1.92, z: 0 },
          ]
        : snap?.f || [],
      intro =
        snap && snap.frames < -90 && !reduce ? (-snap.frames - 90) / 60 : 0;
    const dx = a ? Math.abs(a.x - b.x) : 0,
      dz = a ? Math.abs(a.z - b.z) : 0;
    const x = a ? (a.x + b.x) / 2 : -0.24,
      z = a ? (a.z + b.z) / 2 : 0;
    const impulse = snap
      ? Math.max(...snap.f.map((f) => f.flash / 6)) *
        Math.max(0, 1 - endTime.current * 3)
      : 0;
    const intensity = reduce ? 0 : opts.intensity * 0.01;
    const heavy = !!snap?.f[0]?.slow && endTime.current < 0.45;
    kick.current = T.MathUtils.lerp(
      kick.current,
      (heavy ? 0.098 : 0.047) * impulse * intensity,
      1 - Math.exp(-dt * 19),
    );
    const dist = a
      ? Math.max(6.25 + dz * 0.93, (dx + 4.2) / (0.67 * aspect) + dz * 0.51)
      : Math.max(3.58, 4.34 / aspect);
    // Lift the camera when one fighter is directly behind the other.
    const alignment = 1 - Math.min(1, dx / 2.2);
    const tilt = a
      ? 0.225 +
        Math.min(0.93, dz * 0.095 + Math.min(1, dz / 2) * alignment * 0.77) -
        intro * 0.16
      : 0.083;
    const amt = fresh.current ? 1 : 1 - Math.exp(-dt * (over ? 2.8 : 8));
    at.current.lerp(new T.Vector3(x, a ? 1.12 : 1.11, z), amt);
    camera.position.lerp(
      new T.Vector3(
        x +
          intro * dist * 0.41 +
          kick.current * Math.sin((snap?.frames || 0) * 2.71),
        1.13 + Math.sin(tilt) * dist,
        z + dist * Math.cos(tilt),
      ),
      amt,
    );
    camera.lookAt(at.current);
    // Portrait framing backs the lens away. Keep fog behind both fighters.
    if (scene.fog instanceof T.Fog && snap) {
      const backdrop = camera.position.distanceTo(at.current) + dz * 0.5 + 2;
      const mist = snap.arena === 4 || snap.arena === 5;
      scene.fog.near = Math.max(mist ? 10 : 17, backdrop);
      scene.fog.far =
        scene.fog.near + (mist ? (snap.arena === 4 ? 19 : 25) : 38);
    }
    if (camera instanceof T.PerspectiveCamera) {
      const target = 41 - intensity * (heavy ? 2.9 : impulse * 1.1);
      camera.fov = T.MathUtils.lerp(camera.fov, target, 1 - Math.exp(-dt * 11));
      camera.updateProjectionMatrix();
    }
    fresh.current = false;
  });
  return null;
}
export function Scene({
  kit,
  snap,
  opts,
  me = 0,
}: {
  kit?: Kit;
  snap?: Snapshot;
  opts: Options;
  me?: number;
}) {
  const angle = useRef(0),
    px = useRef<number | null>(null),
    high = opts.quality === "High";
  return (
    <div
      data-arena={snap?.arena}
      className={snap ? "world" : "model"}
      onPointerDown={(e) => {
        if (!snap) {
          px.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }}
      onPointerMove={(e) => {
        if (px.current !== null) {
          angle.current += (e.clientX - px.current) * 0.016;
          px.current = e.clientX;
        }
      }}
      onLostPointerCapture={() => (px.current = null)}
    >
      <Canvas
        dpr={high ? [1, 1.5] : 0.67}
        gl={{ antialias: high, alpha: true, toneMapping: T.NoToneMapping }}
        shadows={high}
        camera={{ fov: 41, near: 0.1, far: 100 }}
      >
        <Sun high={high} id={snap?.arena ?? 0} />
        <Rig snap={snap} opts={opts} />
        {snap ? (
          <>
            <Venue id={snap.arena ?? 0} opts={opts} />
            {snap.people.map((p, i) => (
              <Actor
                key={p.name + i}
                index={i}
                kit={p.kit}
                snap={snap}
                opts={opts}
                mine={me === i}
              />
            ))}
          </>
        ) : (
          <Actor
            key={JSON.stringify(kit)}
            index={0}
            kit={kit!}
            turn={angle}
            opts={opts}
          />
        )}
      </Canvas>
    </div>
  );
}
