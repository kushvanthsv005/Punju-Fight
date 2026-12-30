// Original articulated rooster. Batch each rigid part into one indexed mesh.
import * as T from "three";
import { items, Kit } from "./game";
const pi = Math.PI;
type V = [number, number, number];
const v = (p: V) => new T.Vector3(...p);
function rng(seed: number) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
class Batch {
  constructor(readonly lite = false) {}
  pos: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  vertex(p: T.Vector3, c: T.Color) {
    this.pos.push(p.x, p.y, p.z);
    this.col.push(c.r, c.g, c.b);
  }
  add(g: T.BufferGeometry, c: string, at: V, rot: V = [0, 0, 0]) {
    const start = this.pos.length / 3,
      C = new T.Color(c);
    g.applyMatrix4(
      new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)),
    ).translate(...at);
    const a = g.getAttribute("position");
    for (let i = 0; i < a.count; i++)
      this.vertex(new T.Vector3().fromBufferAttribute(a, i), C);
    for (let i = 0; i < (g.index?.count ?? a.count); i++)
      this.idx.push(start + (g.index?.getX(i) ?? i));
    g.dispose();
  }
  oval(c: string, p: V, d: V, tilt = 0, n = 14) {
    if (this.lite) n = Math.max(6, Math.round(n * 0.65));
    this.add(
      new T.SphereGeometry(1, n, Math.ceil(n * 0.72)).scale(...d),
      c,
      p,
      [0, 0, tilt],
    );
  }
  rod(c: string, a: V, b: V, r: number, s = r) {
    const d = v(b).sub(v(a)),
      q = new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        d.clone().normalize(),
      );
    this.add(
      new T.CylinderGeometry(
        s,
        r,
        d.length(),
        this.lite ? 6 : 9,
      ).applyQuaternion(q),
      c,
      v(a).lerp(v(b), 0.5).toArray(),
    );
  }
  // Curved feather blade with a raised shaft and shaded vanes.
  feather(
    a: V,
    b: V,
    h: V,
    axis: V,
    width: number,
    c: string,
    tip: string,
    l = 7,
  ) {
    if (this.lite) l = Math.max(3, Math.ceil(l * 0.62));
    const cols = this.lite ? 3 : 5;
    const A = v(a),
      B = v(b),
      H = v(h),
      side = v(axis).normalize(),
      s = this.pos.length / 3;
    const C = new T.Color(c),
      D = new T.Color(tip);
    for (let i = 0; i <= l; i++) {
      const u = i / l,
        base = A.clone()
          .lerp(B, u)
          .addScaledVector(H, 4 * u * (1 - u));
      const norm = B.clone()
        .sub(A)
        .addScaledVector(H, 4 - 8 * u)
        .cross(side)
        .normalize();
      const w = width * (0.02 + Math.pow(Math.sin(pi * u ** 1.18), 0.63));
      for (let j = 0; j < cols; j++) {
        const f = [-1, -0.07, 0, 0.07, 1][this.lite ? j * 2 : j];
        const p = base
          .clone()
          .addScaledVector(side, f * w)
          .addScaledVector(norm, (1 - Math.abs(f)) * w * 0.17);
        this.vertex(
          p,
          C.clone()
            .lerp(D, u * u * 0.95)
            .multiplyScalar(
              (0.49 + 0.59 * u) *
                [0.68, 1.06, 1.42, 0.9, 0.62][this.lite ? j * 2 : j],
            ),
        );
        if (i && j) {
          const k = s + i * cols + j;
          this.idx.push(k - cols - 1, k - cols, k, k - cols - 1, k, k - 1);
        }
      }
    }
  }
  mesh() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const m = new T.Mesh(
      g,
      new T.MeshStandardMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        roughness: 0.63,
        metalness: 0.085,
      }),
    );
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
}
export function makeBird(kit: Kit, lite = false) {
  const item = items[kit.bird || "r0"],
    id = Number(item.id.slice(1)),
    rand = rng(321 + id);
  const [width, height, length, crest] = item.shape!;
  let [neck, gold, body, ink, shine] = item.colors;
  if (kit.skin) {
    body = items[kit.skin].colors[0];
    shine = body;
    ink = "#201938";
    neck = body;
    gold = "#ffe7ab";
  }
  const randomColor = (a: string, b: string, f: number) =>
    "#" + new T.Color(a).lerp(new T.Color(b), f).getHexString();
  const skin = "#ba1515",
    scarlet = "#ef2821",
    horn = "#efb652",
    leg = "#d18a3a";
  const torso = new Batch(lite),
    head = new Batch(lite),
    tail = new Batch(lite);
  torso.oval(body, [0, 1.022, 0], [0.72, 0.478, 0.413], 0.11, 26);
  torso.oval(neck, [0.32, 1.24, 0], [0.392, 0.476, 0.36], -0.4, 22);
  // Layer breast and saddle coverts on an ellipsoidal shell.
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 24; j++) {
      const t = ((j + i * 0.47) * pi) / 12,
        k = -0.82 + i * 0.24;
      const point = (u: number): V => [
        0.741 * Math.cos(t) * Math.cos(u),
        1.025 + 0.49 * Math.sin(u) + 0.075 * Math.cos(t),
        0.418 * Math.sin(t) * Math.cos(u),
      ];
      const a = point(k + 0.39),
        b = point(k - 0.23);
      b[0] -= 0.09;
      b[1] -= 0.05;
      const base = id === 18 && rand() < 0.22 ? ink : body;
      torso.feather(
        a,
        b,
        [0.05 * Math.cos(t), 0, 0.052 * Math.sin(t)],
        [-Math.sin(t), 0, Math.cos(t)],
        0.088,
        base,
        randomColor(base, ink, rand() * 0.58),
        5,
      );
    }
  // Head group pivots at the base of the neck.
  head.oval(neck, [0.13, 0.31, 0], [0.274, 0.466, 0.246], -0.28, 20);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 21; j++) {
      const t = ((j + i * 0.47) * 2 * pi) / 21,
        co = Math.cos(t),
        si = Math.sin(t);
      const y = 0.24 + i * 0.116,
        r = 0.259 - i * 0.023;
      const x = 0.095 + 0.035 * i;
      const tip = i === 0 ? 0.46 : 0.36 - i * 0.032;
      head.feather(
        [x + r * co, y, r * si],
        [
          x - 0.134 + (r + 0.115) * co,
          y - tip - 0.06 * rand(),
          (r + 0.108) * si,
        ],
        [0.043 * co, 0.016, 0.046 * si],
        [-si, 0, co],
        0.066,
        randomColor(neck, gold, rand() * 0.44),
        randomColor(neck, gold, rand() * 0.64),
        7,
      );
    }
  head.oval(neck, [0.238, 0.627, 0], [0.241, 0.218, 0.204], 0.05, 24);
  head.oval(skin, [0.32, 0.63, 0], [0.187, 0.167, 0.182], 0, 18);
  for (const s of [-1, 1]) {
    head.oval(scarlet, [0.42, 0.41, s * 0.096], [0.079, 0.169, 0.064], -0.18);
    head.oval("#921719", [0.178, 0.54, s * 0.169], [0.071, 0.092, 0.036], 0.14);
    head.oval("#f4c299", [0.174, 0.543, s * 0.193], [0.055, 0.055, 0.018]);
    head.oval("#50110c", [0.357, 0.671, s * 0.158], [0.069, 0.064, 0.032]);
    head.oval("#ffaf20", [0.36, 0.672, s * 0.179], [0.047, 0.048, 0.023]);
    head.oval("#100d11", [0.367, 0.67, s * 0.198], [0.026, 0.031, 0.012]);
    head.oval("#fffde6", [0.38, 0.684, s * 0.21], [0.009, 0.009, 0.006], 0, 7);
    head.oval(skin, [0.372, 0.732, s * 0.148], [0.097, 0.025, 0.046], -0.23);
  }
  head.rod(horn, [0.422, 0.619, 0], [0.637, 0.557, 0], 0.089, 0.012);
  head.rod("#ffc761", [0.564, 0.587, 0], [0.639, 0.532, 0], 0.035, 0.005);
  head.rod("#bc6724", [0.45, 0.547, 0], [0.597, 0.546, 0], 0.046, 0.008);
  for (let i = 0; i < 6; i++) {
    const x = 0.041 + i * 0.076,
      y = 0.793 + 0.058 * Math.sin(i * 0.61);
    head.oval(
      scarlet,
      [x, y, 0],
      [0.102, (0.078 + 0.064 * rand()) * crest, 0.046],
      0.39,
    );
    head.rod(
      scarlet,
      [x, y, 0],
      [x - 0.059, y + crest * (0.127 + 0.065 * Math.sin(0.74 * i)), 0],
      0.057,
      0.005,
    );
  }
  head.oval(skin, [0.212, 0.801, 0], [0.274, 0.08, 0.064], 0.045);
  // Arched, tapered sickles, then shorter glossy tail coverts.
  for (const s of [-1, 1])
    for (let j = 0; j < 14; j++) {
      const u = j / 13,
        q = rand() * 0.12;
      tail.feather(
        [0.03, 0.03, 0.09 * s],
        [
          -length * (1.18 - 0.47 * u + q),
          0.27 - 0.51 * u + q,
          s * (0.1 + u * 0.24),
        ],
        [-0.02 + 0.22 * u, 0.74 - 0.43 * u, s * 0.14],
        [0.79, 0.51, s * 0.23],
        0.094 + q * 0.13,
        ink,
        randomColor(ink, shine, 0.25 + rand() * 0.75),
        15,
      );
    }
  for (const s of [-1, 1])
    for (let j = 0; j < 10; j++) {
      const u = j / 10;
      tail.feather(
        [0.22, 0, s * 0.094],
        [-0.68 + u * 0.26, 0.48 - 0.84 * u, s * 0.32],
        [-0.02, 0.21, 0.079 * s],
        [0.4, 0.88, -0.1 * s],
        0.09,
        body,
        j < 3 ? gold : shine,
        9,
      );
    }
  const root = new T.Group(),
    spine = new T.Group(),
    chest = torso.mesh(),
    face = head.mesh(),
    train = tail.mesh();
  root.add(spine);
  spine.add(chest, face, train);
  spine.scale.set(width, 1, width);
  face.position.set(0.363, 1.205, 0);
  face.scale.y = height;
  train.position.set(-0.46, 1.185, 0);
  const wings: T.Mesh[] = [],
    feet: T.Mesh[] = [];
  for (const s of [-1, 1]) {
    const w = new Batch(lite),
      foot = new Batch(lite);
    w.oval(ink, [-0.287, -0.095, s * 0.01], [0.514, 0.29, 0.136], 0.25, 16);
    for (let j = 0; j < 11; j++) {
      const u = j / 10;
      w.feather(
        [0.013, 0.04, 0.006 * s],
        [-0.99 + u * 0.47, 0.065 - 0.53 * u, 0.069 * s],
        [-0.04, 0.04, 0.055 * s],
        [0.4, 1, 0],
        0.084,
        ink,
        randomColor(ink, shine, rand() * 0.57),
        9,
      );
    }
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 7; j++) {
        const u = j / 6,
          z = (0.083 + i * 0.027) * s;
        const x = -0.34 + 0.166 * i;
        w.feather(
          [x + 0.12, 0.112 - u * 0.225, z],
          [x - 0.38 + 0.206 * u, 0.075 - u * 0.45 + 0.05 * i, z],
          [-0.035, 0.013, 0.052 * s],
          [0.21, 1, 0],
          0.084,
          i === 2 ? body : ink,
          randomColor(
            i === 2 ? body : ink,
            i === 2 ? gold : shine,
            0.12 + rand() * 0.63,
          ),
          7,
        );
      }
    if (kit.guard) {
      const c = items[kit.guard].colors[0];
      w.oval(
        "#593118",
        [-0.115, 0.023, s * 0.167],
        [0.257, 0.182, 0.058],
        0.23,
      );
      w.oval(c, [-0.115, 0.036, s * 0.193], [0.239, 0.167, 0.058], 0.23);
      const n = Number(kit.guard[1]) + 1;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 2 * pi;
        w.oval(
          "#ffe3a1",
          [-0.115 + 0.16 * Math.cos(a), 0.033 + 0.107 * Math.sin(a), s * 0.238],
          [0.021, 0.023, 0.019],
          0,
          7,
        );
      }
      w.oval("#722328", [-0.115, 0.04, 0.25 * s], [0.085, 0.085, 0.025]);
      w.oval("#ffce5c", [-0.115, 0.04, 0.267 * s], [0.052, 0.052, 0.016]);
    }
    const wing = w.mesh();
    wing.position.set(0.276, 1.235, s * 0.311);
    spine.add(wing);
    wings.push(wing);
    foot.oval(body, [0.002, -0.031, 0], [0.183, 0.24, 0.136], -0.28);
    foot.rod(leg, [-0.04, -0.16, 0], [-0.107, -0.287, 0], 0.06, 0.044);
    foot.rod(leg, [-0.107, -0.287, 0], [0.012, -0.623, 0], 0.045, 0.034);
    for (let j = 0; j < 8; j++)
      foot.oval(
        horn,
        [-0.104 + j * 0.0147, -0.3 - j * 0.04, 0],
        [0.044, 0.012, 0.045],
        0.26,
        7,
      );
    for (const k of [-1, 0, 1, 2]) {
      const end: V =
        k === 2
          ? [-0.137, -0.655, 0]
          : [0.267 - 0.065 * Math.abs(k), -0.66, k * 0.133];
      foot.rod(leg, [0.012, -0.622, 0], end, 0.035, 0.014);
    }
    if (kit.blade) {
      const c = items[kit.blade].colors[0],
        n = 1 + Number(kit.blade[1]);
      for (let i = 0; i < n; i++) {
        foot.feather(
          [-0.01, -0.405, s * 0.088],
          [-0.478 + 0.04 * i, -0.107 - i * 0.132, s * 0.126],
          [-0.028, -0.06, s * 0.02],
          [0.31, 0.85, 0],
          0.048,
          c,
          "#ffffff",
        );
      }
      foot.oval(c, [-0.045, -0.393, 0.08 * s], [0.065, 0.066, 0.047]);
    }
    const legMesh = foot.mesh();
    legMesh.position.set(0.025, 0.68, s * 0.164);
    root.add(legMesh);
    feet.push(legMesh);
  }
  return { root, spine, face, train, wings, feet };
}
export function dispose(root: T.Object3D) {
  root.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Points) {
      o.geometry.dispose();
      for (const m of [o.material].flat()) {
        m.map?.dispose();
        m.dispose();
      }
    }
  });
}
