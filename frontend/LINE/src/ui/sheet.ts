export type Snap = "peek" | "half" | "full";
export type Offsets = Record<Snap, number>;

/** translateY (px, from the sheet's fully open position) for each snap point. */
export function snapOffsets(containerH: number, sheetH: number, peekVisible: number): Offsets {
  const half = Math.max(0, sheetH - containerH * 0.5);
  const peek = Math.max(half, Math.min(sheetH, sheetH - peekVisible));
  return { full: 0, half, peek };
}

const ORDER: Snap[] = ["full", "half", "peek"];

/** velocity in px/ms, negative = moving up. A flick steps one snap; a slow release goes to the closest. */
export function nearestSnap(offset: number, velocity: number, o: Offsets): Snap {
  let best: Snap = "peek";
  for (const s of ORDER) if (Math.abs(o[s] - offset) < Math.abs(o[best] - offset)) best = s;
  if (Math.abs(velocity) < 0.5) return best;
  const i = ORDER.indexOf(best) + (velocity < 0 ? -1 : 1);
  return ORDER[Math.min(ORDER.length - 1, Math.max(0, i))] ?? best;
}

export const nextSnap = (s: Snap): Snap => (s === "peek" ? "half" : s === "half" ? "full" : "peek");
