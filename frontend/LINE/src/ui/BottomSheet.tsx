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
  const drag = useRef<{ y: number; start: number; active: boolean } | null>(null);
  // Where a free drag was released (px). It wins over the snap point until the handle or keys are used.
  const free = useRef<number | null>(null);

  const geometry = () => {
    const el = root.current;
    const parentH = el?.parentElement?.clientHeight ?? 0;
    const sheetH = el?.clientHeight ?? 0;
    return snapOffsets(parentH, sheetH, PEEK_VISIBLE);
  };
  const rest = () => {
    const o = geometry();
    return Math.min(free.current ?? o[snap], o.peek);
  };
  const place = (px: number, dragging: boolean) => {
    const el = root.current;
    if (!el) return;
    el.style.setProperty("--sheet-y", `${px.toString()}px`);
    el.dataset["dragging"] = dragging ? "true" : "false";
  };

  useEffect(() => {
    const el = root.current;
    place(rest(), false);
    const parent = el?.parentElement;
    if (!parent || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      place(rest(), false);
    });
    ro.observe(parent);
    return () => {
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helpers only read refs and `snap`
  }, [snap]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = { y: e.clientY, start: rest(), active: false };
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
    const at = Math.min(o.peek, Math.max(0, d.start + (e.clientY - d.y)));
    free.current = at;
    place(at, false);
    const target = nearestSnap(at, 0, o);
    if (target !== snap) onSnapChange(target);
  };
  const toSnap = (s: Snap) => {
    free.current = null;
    onSnapChange(s);
  };
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowUp") toSnap(snap === "peek" ? "half" : "full");
    else if (e.key === "ArrowDown") toSnap(snap === "full" ? "half" : "peek");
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
            toSnap(nextSnap(snap));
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
