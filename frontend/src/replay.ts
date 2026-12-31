import type { Snapshot } from "./game";

export type ReplayFrame = { snap: Snapshot; frame: number; best: number };
export type Highlight = { label: string; frames: ReplayFrame[] };
export function capture(buffer: ReplayFrame[], snap: Snapshot) {
  if (snap.state !== "active" && snap.state !== "completed") return;
  const frame = snap.frames;
  const last = buffer.at(-1);
  if (!snap.result && last && frame - last.frame < 3) return;
  if (snap.result && last?.snap.result) return;
  buffer.push({
    snap: structuredClone(snap),
    frame,
    best: Math.max(0, ...snap.f.map((p) => p.best)),
  });
  if (buffer.length > 620) buffer.shift();
}
export function highlights(buffer: ReplayFrame[]): Highlight[] {
  if (buffer.length < 2) return [];
  const best = Math.max(...buffer.map((f) => f.best));
  const end = buffer.at(-1)!.frame;
  const moment = buffer.find((f) => f.best === best)?.frame ?? 0;
  const result: Highlight[] = [];
  if (best >= 2 && moment < end - 45) {
    const segment = buffer.filter(
      (f) => f.frame >= Math.max(0, moment - 100) && f.frame <= moment + 15,
    );
    if (segment.length > 1)
      result.push({ label: `${best}× Best combo`, frames: segment });
  }
  result.push({
    label:
      buffer.at(-1)!.snap.result?.winner === null
        ? "Final moments"
        : "Winning moment",
    frames: buffer.filter((f) => f.frame >= end - 120),
  });
  return result;
}

// A short visual-only sequence for genuine decided finishes, never forfeits,
// reconnect timeouts, draws or interrupted rooms. Keep terminal pose active
// during the replay; the authoritative terminal snapshot is shown afterwards.
export function slowFinish(
  buffer: ReplayFrame[],
  reducedMotion = false,
): Highlight | null {
  if (reducedMotion) return null;
  const last = buffer.at(-1);
  if (
    !last ||
    last.snap.state !== "completed" ||
    !last.snap.result ||
    last.snap.result.winner === null ||
    !["yield", "time"].includes(last.snap.result.reason)
  )
    return null;
  const frames = buffer.filter(
    (f) => f.frame >= last.frame - 27 && f.frame <= last.frame,
  );
  if (frames.length < 3 || !frames.some((f) => f.snap.state === "active"))
    return null;
  return {
    label: "Slow-motion finish",
    frames: frames.map((f) =>
      f === last
        ? { ...f, snap: { ...f.snap, state: "active", result: null } }
        : f,
    ),
  };
}

export function finishDelay(frames: ReplayFrame[], index: number): number {
  const next = frames[index + 1];
  return next
    ? Math.max(
        100,
        Math.min(260, ((next.frame - frames[index].frame) * 2000) / 30),
      )
    : 220;
}