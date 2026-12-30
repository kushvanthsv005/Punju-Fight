// All landmarks are generated in world space. Static props share two batches.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
export const stages = [
  [
    "Godavari Village",
    "గోదావరి పల్లె",
    "Harvest gold",
    "#ffca77",
    "#ffda8a",
    "#89cdfe",
    "#bb713a",
  ],
  [
    "Konaseema",
    "కోనసీమ",
    "Coconut river",
    "#66f4d9",
    "#fff9d3",
    "#27aed9",
    "#b58252",
  ],
  [
    "Royal Palace",
    "రాజ ప్రాసాదం",
    "Court of gold",
    "#ffbd48",
    "#ffe9af",
    "#7590e2",
    "#b09589",
  ],
  [
    "Desert Arena",
    "ఎడారి",
    "Dunes at dusk",
    "#ff9166",
    "#ffe18f",
    "#bf405e",
    "#df8650",
  ],
  [
    "Forest Arena",
    "అడవి",
    "Hidden falls",
    "#99e577",
    "#eaffbf",
    "#568c94",
    "#766345",
  ],
  [
    "Rainy Arena",
    "వాన",
    "Monsoon grounds",
    "#76dcff",
    "#aaacc6",
    "#303c68",
    "#464e60",
  ],
  [
    "Night Festival",
    "దీపోత్సవం",
    "Lantern parade",
    "#ff9fce",
    "#61377e",
    "#0d103a",
    "#522c47",
  ],
  [
    "Mountain Arena",
    "కొండ శిఖరం",
    "Above the clouds",
    "#a7dbff",
    "#ffedd3",
    "#5173b7",
    "#827879",
  ],
];
const tau = 2 * Math.PI;
export function landscape(root: T.Group, id: number) {
  const [, , , accent, horizon, sky] = stages[id];
  let seed = 734892 + id;
  const rnd = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const groups: T.BufferGeometry[][] = [[], []];
  function put(
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    c: string,
    lit = 0,
  ) {
    const h = g.index ? g.toNonIndexed() : g;
    h.translate(x, y, z);
    h.deleteAttribute("uv");
    h.computeVertexNormals();
    const col = new T.Color(c),
      a = h.getAttribute("position"),
      rgb = new Float32Array(a.count * 3);
    for (let k = 0; k < a.count; k++) col.toArray(rgb, k * 3);
    h.setAttribute("color", new T.BufferAttribute(rgb, 3));
    groups[lit].push(h);
  }
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    lit = 0,
  ) => put(new T.BoxGeometry(w, h, d), x, y, z, c, lit);
  const rock = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    lit = 0,
  ) =>
    put(
      new T.DodecahedronGeometry(1).rotateY(rnd() * 4).scale(w, h, d),
      x,
      y,
      z,
      c,
      lit,
    );
  const tower = (
    x: number,
    y: number,
    z: number,
    r: number,
    t: number,
    h: number,
    c: string,
    sides = 12,
    lit = 0,
  ) => put(new T.CylinderGeometry(t, r, h, sides), x, y + h * 0.5, z, c, lit);
  const branch = (
    x: number,
    y: number,
    z: number,
    X: number,
    Y: number,
    Z: number,
    r: number,
    c: string,
  ) => {
    const d = new T.Vector3(X - x, Y - y, Z - z);
    put(
      new T.CylinderGeometry(r * 0.65, r, d.length(), 6).applyQuaternion(
        new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          d.normalize(),
        ),
      ),
      (x + X) / 2,
      (y + Y) / 2,
      (z + Z) / 2,
      c,
    );
  };
  function palm(x: number, z: number, h: number) {
    const drift = rnd() * 1.6 - 0.8;
    branch(x, -0.3, z, x + drift * 0.7, h * 0.64, z, 0.17, "#663e29");
    branch(x + drift * 0.7, h * 0.62, z, x + drift, h, z, 0.116, "#956442");
    x += drift;
    for (let i = 0; i < 11; i++) {
      const a = i * 2.399,
        j = (i % 4) / 4;
      const blade = new T.PlaneGeometry(0.75, 2.8, 2, 9);
      const p = blade.getAttribute("position");
      for (let k = 0; k < p.count; k++) {
        const t = p.getY(k) / 2.8 + 0.5,
          v = p.getX(k);
        p.setXYZ(
          k,
          v * Math.sin(Math.PI * t) ** 0.62,
          Math.sin(t * 2.8) * (0.9 + j) - t * t * 1.31 - 0.44 * Math.abs(v),
          t * (2 + j),
        );
      }
      put(
        blade.rotateY(a),
        x,
        h,
        z,
        ["#427e3b", "#6b983e", "#23562e", "#82b443"][i % 4],
      );
      if (i < 4)
        rock(
          x + 0.15 * Math.sin(a),
          h - 0.18,
          z + 0.15 * Math.cos(a),
          0.13,
          0.17,
          0.13,
          "#a88e41",
        );
    }
  }
  function house(x: number, z: number, night = false) {
    const c = night ? "#703854" : "#f8c784";
    box(x, 1, z, 3.7, 2.3, 2.6, c);
    for (let j = -1; j < 2; j++) {
      box(
        x + 1.17 * j,
        j ? 1.3 : 0.86,
        z + 1.31,
        0.58,
        j ? 0.62 : 1.73,
        0.05,
        j && night ? "#ffc067" : "#492230",
        j && night ? 1 : 0,
      );
      tower(x + j * 1.65, -0.07, z + 1.83, 0.076, 0.071, 2.15, "#713d27");
    }
    put(
      new T.CylinderGeometry(0.74, 2.93, 1.34, 4)
        .rotateY(Math.PI / 4)
        .scale(1.21, 1, 1),
      x,
      2.62,
      z,
      night ? "#542139" : "#bc512c",
    );
    box(x, 1.94, z, 4.87, 0.17, 4.36, "#713426");
  }
  function lantern(x: number, y: number, z: number, j: number) {
    const c = ["#ff7846", "#ffe184", "#ff387d", "#51e6f3"][j % 4];
    tower(x, y - 0.33, z, 0.13, 0.13, 0.66, "#703743", 8);
    rock(x, y, z, 0.237, 0.313, 0.237, c, 1);
    tower(x, y - 0.56, z, 0.031, 0.029, 0.22, "#ffb031", 6, 1);
  }
  // Sky dome with a soft sun disc and aerial perspective.
  const dome = new T.Mesh(
    new T.SphereGeometry(55, 36, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new T.Color(sky) },
        low: { value: new T.Color(horizon) },
        disc: { value: new T.Color(id === 6 ? "#e6faff" : "#fff7c2") },
        sun: {
          value: new T.Vector3(
            id === 3 ? 0.24 : -0.26,
            id === 3 ? 0.108 : 0.23,
            -1,
          ).normalize(),
        },
        visibleSun: { value: id === 5 ? 0 : 1 },
      },
      vertexShader:
        "varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 dir;uniform vec3 top,low,disc,sun;uniform float visibleSun;void main(){
 vec3 v=normalize(dir);float d=distance(v,sun);vec3 sky=mix(low,top,smoothstep(-.09,.34,v.y));
 sky+=disc*.22*exp(-9.*d)*visibleSun;
 gl_FragColor=vec4(mix(sky,disc,(1.-smoothstep(.047,.051,d))*visibleSun),1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  root.add(dome);
  if (id !== 0 && id !== 6) {
    for (let i = 0; i < 45; i++) {
      const x = (rnd() - 0.5) * 60,
        z = -15 - rnd() * 18,
        h = 1 + rnd() * 3.4;
      if (id === 7) {
        const alt = h * 2.2;
        tower(
          x,
          -5,
          z,
          alt * 0.95,
          0,
          alt + 5,
          i % 2 ? "#62799a" : "#7484a7",
          8,
        );
        tower(
          x,
          alt - (alt + 5) * 0.245,
          z,
          alt * 0.239,
          0,
          (alt + 5) * 0.247,
          "#fff8f1",
          8,
        );
      } else
        rock(
          x,
          -0.7,
          z,
          3 + rnd() * 5,
          h,
          4,
          ["", "#56906b", "#937b8a", "#bf6553", "#255149", "#35425a"][id],
        );
    }
  }
  if (id === 0 || id === 1) {
    for (let j = 0; j < 18; j++)
      palm((j % 2 ? 1 : -1) * (5 + rnd() * 11), -6 - rnd() * 8, 3 + rnd() * 4);
    if (id === 1) {
      for (let i = -3; i <= 3; i++) house(i * 4.7, -17 + rnd() * 2);
      box(0, -0.28, -11, 65, 0.34, 10, "#268d9d");
      for (let i = 0; i < 140; i++)
        box(
          rnd() * 30 - 15,
          -0.101,
          -6 - rnd() * 9,
          0.13 + rnd() * 1.41,
          0.019,
          0.03,
          "#8bddce",
        );
      for (let j = 0; j < 3; j++) {
        const x = -5 + j * 5,
          z = -9 - j * 0.65;
        tower(x, 0.13, z, 0.037, 0.033, 2.1, "#764029");
        put(
          new T.BufferGeometry().setFromPoints([
            new T.Vector3(0, 2.14, 0),
            new T.Vector3(1.04, 0.46, 0),
            new T.Vector3(0.03, 0.46, 0),
          ]),
          x,
          0,
          z,
          j % 2 ? "#fff3cf" : "#ed7a47",
        );
        rock(x, 0.12, z, 1.39, 0.26, 0.28, "#6a3d2b");
      }
    } else
      for (let i = -12; i <= 12; i++)
        box(i, 0, -8.68, 1, 0.4, 3.1, i % 2 ? "#7daa39" : "#9bc048");
  } else if (id === 2) {
    for (let i = -5; i <= 5; i++) {
      const x = i * 3.12,
        z = -10.1 + 0.039 * x * x;
      for (const [y, r, t, h, c] of [
        [0, 0.72, 0.64, 0.38, "#ac6d4c"],
        [0.38, 0.56, 0.49, 0.35, "#ffc955"],
        [0.73, 0.4, 0.35, 3.18, "#e9b873"],
        [3.9, 0.41, 0.66, 0.63, "#ffd27c"],
        [4.55, 0.76, 0.76, 0.31, "#9e5941"],
      ] as const)
        tower(x, y, z, r, t, h, c);
      for (let j = 0; j < 5; j++)
        tower(
          x,
          0.89 + j * 0.72,
          z,
          0.419 - j * 0.009,
          0.419 - j * 0.009,
          0.065,
          "#b86b26",
        );
      box(x, 5, z, 3.4, 0.54, 1.33, "#bb684a");
      box(x, 5.29, z, 3.36, 0.1, 1.6, "#ffe691");
      if (i < 5) {
        const arch = new T.TorusGeometry(1.55, 0.18, 6, 18, Math.PI);
        put(arch, x + 1.56, 3.04, z, "#ffce77");
        lantern(x + 1.52, 3.89, z, 1);
      }
      if (!(i % 2)) {
        tower(x, 5.34, z, 1.25, 0.88, 0.62, "#ffc572");
        rock(x, 6, z, 1.05, 1.33, 1.04, "#d89743");
        tower(x, 7.13, z, 0.19, 0.02, 1.03, "#ffdf70");
      }
    }
    for (let j = 0; j < 6; j++)
      box(
        0,
        0.072 * j,
        -7 - j * 0.44,
        29,
        0.13,
        0.51,
        j % 2 ? "#e3af77" : "#ba8256",
      );
  } else if (id === 3) {
    for (let i = 0; i < 27; i++) {
      const x = (i % 2 ? 1 : -1) * (3.6 + rnd() * 14),
        z = -8 - rnd() * 8,
        H = rnd() * 5 + 1.12;
      for (let k = 0; k < 6; k++) {
        const w = (1 - k * 0.074) * (1.25 + rnd() * 0.52);
        tower(
          x,
          (H * k) / 6 - 0.17,
          z,
          w,
          w * 0.92,
          H / 6 + 0.1,
          ["#a54d3c", "#bd613b", "#ce7348", "#b1553c", "#cb6739", "#ec9259"][k],
          7,
        );
      }
    }
    for (let i = 0; i < 82; i++)
      rock(
        rnd() * 28 - 14,
        -0.05,
        -7 - rnd() * 4,
        0.62,
        0.13 + rnd() * 0.35,
        0.42,
        "#cc7045",
      );
  } else if (id === 4 || id === 5) {
    for (let i = 0; i < 56; i++) {
      const z = -7 - rnd() * 14,
        x = (i % 2 ? 1 : -1) * (id === 4 ? 2.9 + rnd() * 16 : rnd() * 19),
        h = 3.1 + rnd() * 8;
      if (id === 4) {
        tower(x, -0.1, z, 0.28, 0.11, h, "#523328", 7);
        for (let k = 0; k < 4; k++)
          rock(
            x + Math.cos(k * 2) * 1.05,
            h - k * 0.44,
            z + Math.sin(k * 2) * 1.2,
            2,
            1.5,
            2,
            ["#447639", "#335b31", "#698736", "#317657"][k],
          );
      } else
        for (let k = 0; k < 3; k++)
          tower(
            x,
            k * h * 0.21 - 0.1,
            z,
            1.93 - 0.3 * k,
            0,
            h * 0.65,
            k % 2 ? "#233447" : "#294952",
            8,
          );
    }
    if (id === 4) {
      for (let i = 0; i < 75; i++)
        rock(
          rnd() * 10 - 5,
          rnd() * 4.3,
          -11 - rnd() * 2,
          1,
          1.4,
          1.6,
          "#38584c",
        );
      for (let i = -9; i <= 9; i++)
        box(
          i * 0.145,
          2.53,
          -9.62 + rnd() * 0.16,
          0.18,
          5.29,
          0.21,
          i % 3 ? "#70ccd2" : "#d7fff5",
        );
      for (let j = 0; j < 30; j++)
        rock(
          (rnd() - 0.5) * 4,
          0.13,
          -9.2 + rnd() * 0.8,
          0.49,
          0.47,
          0.42,
          "#dbffef",
        );
    }
    for (let i = 0; i < 65; i++)
      rock(
        rnd() * 28 - 14,
        -0.08,
        -7 - rnd() * 2,
        0.83,
        rnd() * 0.87,
        0.84,
        id === 4 ? "#39693e" : "#3b4752",
      );
  } else if (id === 6) {
    for (let j = -4; j <= 4; j++) house(j * 4.63, -11.7, true);
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 25; i++) {
        const x = (i - 12) * 0.9,
          y = 4.44 + 1.26 * k + 0.81 * Math.cos(i * 0.61 + k),
          z = -7.8 - k;
        lantern(x, y, z, i + k);
        if (i < 24)
          branch(
            x,
            y + 0.33,
            z,
            x + 0.9,
            4.77 + 1.26 * k + 0.81 * Math.cos((i + 1) * 0.61 + k),
            z,
            0.018,
            "#321429",
          );
      }
    for (let i = 0; i < 275; i++)
      rock(
        rnd() * 62 - 31,
        rnd() * 15 + 1,
        -27,
        0.033,
        0.033,
        0.033,
        "#fffbdb",
        1,
      );
  } else {
    for (let i = 0; i < 24; i++) {
      const a = (i * tau) / 24,
        x = 6.93 * Math.cos(a),
        z = 6.93 * Math.sin(a);
      tower(x, -0.6, z, 0.28, 0.17, z > 2 ? 0.92 : 1.77, "#8a859b", 6);
      if (z < 0) tower(x, 1.18, z, 0.22, 0.02, 0.41, accent);
    }
    tower(0, -5.6, 0, 6.31, 7.63, 5.54, "#685f72", 32);
  }
  if (id !== 7)
    box(
      0,
      id === 1 ? -0.67 : -0.32,
      0,
      67,
      0.58,
      67,
      [
        "#8cbb4f",
        "#649957",
        "#be9a73",
        "#df9048",
        "#41834c",
        "#415369",
        "#371f39",
      ][id],
    );
  groups.forEach((arr, i) => {
    if (!arr.length) return;
    const g = mergeGeometries(arr);
    const mat = i
      ? new T.MeshBasicMaterial({ vertexColors: true })
      : new T.MeshStandardMaterial({
          vertexColors: true,
          side: T.DoubleSide,
          roughness: 0.86,
        });
    const mesh = new T.Mesh(g, mat);
    mesh.receiveShadow = true;
    root.add(mesh);
  });
}
