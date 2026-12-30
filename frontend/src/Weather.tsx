import * as T from "three";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
export function Weather({
  id,
  high,
  reduce,
  dim,
}: {
  id: number;
  high: boolean;
  reduce: boolean;
  dim: boolean;
}) {
  const ref = useRef<T.InstancedMesh>(null!);
  const n = high ? 180 : 79;
  const dummy = useMemo(() => new T.Object3D(), []);
  const colors = useMemo(
    () =>
      ["#ff795e", "#ffcf56", "#82ffea", "#ff69ae"].map((c) => new T.Color(c)),
    [],
  );
  useFrame(({ clock }) => {
    const t = reduce ? 0 : clock.elapsedTime;
    const m = ref.current;
    for (let i = 0; i < n; i++) {
      const f = i * 7.1341,
        phase = (t * 0.39 + i * 0.618) % 1;
      let x = Math.sin(f) * 11,
        y = phase * 6,
        z = -7 + Math.sin(i * 2) * 4,
        w = 0.018,
        h = 0.019;
      if (id === 5) {
        x += 0.52 - y * 0.11;
        y = 8 - ((t * 12 + i * 0.7153) % 8);
        z += 5;
        w = 0.009;
        h = 0.138;
      } else if (id === 3 || id === 0 || id === 2) {
        x = ((i * 4.23 + t * (id === 3 ? 2.1 : 0.51)) % 24) - 12;
        y = ((i * 0.271) % 4) + 0.3 * Math.sin(t + i);
        w = id === 3 ? 0.052 : 0.024;
        h = 0.013;
      } else if (id === 6) {
        const u = (t * 0.42 + Math.floor(i / 45) * 0.27) % 1,
          a = i * 2.4;
        const b = Math.floor(i / 45);
        x = -9 + b * 5 + Math.cos(a) * u * 2.74;
        y = 5 + (b % 2) * 2 + u * Math.sin(a) * 2.53 - u * u * 1.3;
        z = -14;
        w = h = (1 - u) * 0.067;
        m.setColorAt(i, colors[b % 4]);
      } else if (id === 4 && i % 2 === 0) {
        x = Math.sin(i * 6) * 1.3;
        y = 5.1 - ((t * 5 + i * 0.43) % 5.1);
        z = -9.34;
        h = 0.19;
        w = 0.042;
      } else if (id === 7 || id === 1) {
        x = ((i * 5.61 + t * 0.57) % 42) - 21;
        z = -13 - Math.cos(i * 5) * 2;
        y = (id === 7 ? 0.03 : 5) + ((i * 0.18) % 2.6);
        w = 1.67;
        h = 0.35;
      } else {
        x += Math.cos(i + t);
        y += 0.4 * Math.sin(i + t);
      }
      dummy.position.set(x, y, z);
      dummy.scale.set(w, h, w);
      dummy.rotation.z = id === 5 ? 0.16 : i % 2 ? 0.1 : -0.1;
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh
      key={id}
      ref={ref}
      frustumCulled={false}
      args={[undefined, undefined, n]}
    >
      <sphereGeometry args={[1, 5, 4]} />
      <meshBasicMaterial
        color={
          [
            "#ffe894",
            "#fffef6",
            "#ffe240",
            "#ffe29c",
            "#ceff90",
            "#abd9ec",
            "#ffffff",
            "#f8f8ff",
          ][id]
        }
        depthWrite={false}
        transparent
        opacity={
          (dim ? 0.47 : 1) *
          [0.62, 0.11, 0.66, 0.55, 0.71, 0.49, 0.98, 0.16][id]
        }
      />
    </instancedMesh>
  );
}
