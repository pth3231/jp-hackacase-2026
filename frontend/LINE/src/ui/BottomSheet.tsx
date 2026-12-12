import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { cn } from "./cn";
import { nearestSnap, nextSnap, snapOffsets, type Snap } from "./sheet";

export type { Snap } from "./sheet";

const PEEK_VISIBLE = 168;

/**
 * Draggable sheet over a map. Parent must be `relative` and sized to the area the sheet may use.
 * The only dynamic value is its translateY, written to the `--sheet-y` custom property (a Tailwind
 * utility can't express a per-frame pixel value); everything else is utility classes.
 */
export function BottomSheet({
  title,
  snap,
  onSnapChange,
  header,
  children,
}: {
  title: string;
  snap: Snap;
  onSnapChange: (s: Snap) => void;
  header: ReactNode;
  children: ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  const drag = useRef<{ y: number; t: number; start: number; active: boolean } | null>(null);

  const geometry = () => {
    const el = root.current;
    const parentH = el?.parentElement?.clientHeight ?? 0;
    const sheetH = el?.clientHeight ?? 0;
    return snapOffsets(parentH, sheetH, PEEK_VISIBLE);
  };
  const place = (px: number, dragging: boolean) => {
    const el = root.current;
    if (!el) return;
    el.style.setProperty("--sheet-y", `${px.toString()}px`);
    el.dataset["dragging"] = dragging ? "true" : "false";
  };

  useEffect(() => {
    const el = root.current;
    place(geometry()[snap], false);
    const parent = el?.parentElement;
    if (!parent || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      place(geometry()[snap], false);
    });
    ro.observe(parent);
    return () => {
      ro.disconnect();
    };
  }, [snap]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = { y: e.clientY, t: e.timeStamp, start: geometry()[snap], active: false };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    // Capture lazily: capturing on pointerdown would retarget the handle button's click.
    if (!d.active) {
      if (Math.abs(e.clientY - d.y) < 6) return;
      d.active = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const o = geometry();
    const next = Math.min(o.peek, Math.max(0, d.start + (e.clientY - d.y)));
    place(next, true);
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.active) return;
    const o = geometry();
    const dy = e.clientY - d.y;
    const dt = Math.max(1, e.timeStamp - d.t);
    const target = nearestSnap(d.start + dy, dy / dt, o);
    place(o[target], false);
    if (target !== snap) onSnapChange(target);
  };
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowUp") onSnapChange(snap === "peek" ? "half" : "full");
    else if (e.key === "ArrowDown") onSnapChange(snap === "full" ? "half" : "peek");
    else return;
    e.preventDefault();
  };

  return (
    <section
      ref={root}
      role="region"
      aria-label={title}
      data-snap={snap}
      className={cn(
        "pointer-events-auto absolute inset-x-0 bottom-0 z-sheet flex h-[calc(100%-var(--spacing-topbar))] flex-col",
        "rounded-t-xl bg-surface shadow-sheet translate-y-(--sheet-y,60%)",
        "transition-transform duration-(--duration-sheet) ease-out data-[dragging=true]:transition-none",
      )}
    >
      <div
        className="touch-none select-none"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <button
          type="button"
          aria-label={`Resize ${title.toLowerCase()}`}
          onClick={() => {
            onSnapChange(nextSnap(snap));
          }}
          onKeyDown={key}
          className="mx-auto flex h-6 w-full items-center justify-center"
        >
          <span aria-hidden="true" className="h-1.5 w-10 rounded-pill bg-border-strong" />
        </button>
        <div className="px-4 pb-3">{header}</div>
      </div>
      <div
        className={cn(
          "min-h-0 flex-1 overscroll-contain pb-(--sheet-y,0px)",
          snap === "peek" ? "overflow-hidden" : "overflow-y-auto",
        )}
      >
        {children}
      </div>
    </section>
  );
}
