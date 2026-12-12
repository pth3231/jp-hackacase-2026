import type { ReactNode } from "react";

import type { LucideIcon } from "./icons";

/**
 * Light, desaturated placeholder basemap. Real tiles (MapLibre etc.) replace the <MapCanvas> body
 * later; MapMarker and RouteLine are drawn in the same 400x800 space so they carry over.
 */
export function MapCanvas({ children }: { children?: ReactNode }) {
  return (
    <svg
      role="img"
      aria-label="Map (placeholder)"
      viewBox="0 0 400 800"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 z-map size-full"
    >
      <rect width="400" height="800" className="fill-map-land" />
      <path
        d="M-20 90 C60 60 120 130 200 110 S340 40 430 70 L430 -10 L-20 -10Z"
        className="fill-map-water"
      />
      <path
        d="M250 380 C310 350 380 380 430 360 L430 520 C370 540 300 500 250 520Z"
        className="fill-map-park"
      />
      <path d="M-20 560 C40 540 90 580 140 560 L140 700 L-20 700Z" className="fill-map-park" />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <g className="stroke-map-road-edge" strokeWidth="14">
          <path d="M-10 300 C100 280 160 360 260 330 S380 250 420 270" />
          <path d="M120 -10 C140 200 90 420 150 560 S210 720 190 810" />
          <path d="M-10 640 C120 620 250 700 420 600" />
        </g>
        <g className="stroke-map-road" strokeWidth="11">
          <path d="M-10 300 C100 280 160 360 260 330 S380 250 420 270" />
          <path d="M120 -10 C140 200 90 420 150 560 S210 720 190 810" />
          <path d="M-10 640 C120 620 250 700 420 600" />
        </g>
        <g className="stroke-map-road" strokeWidth="5">
          <path d="M260 330 C270 420 330 470 340 560 S320 700 330 810" />
          <path d="M-10 440 C40 430 80 450 150 440" />
          <path d="M220 130 L330 210" />
        </g>
      </g>
      {children}
    </svg>
  );
}

/** Bright, glowing active route. `d` is the full path; `doneD` an optional travelled part. */
export function RouteLine({ d, remainingD }: { d: string; remainingD?: string }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} strokeWidth="16" className="stroke-route-glow" />
      <path d={d} strokeWidth="5" className="stroke-primary" />
      {remainingD ? (
        <path d={remainingD} strokeWidth="5" strokeDasharray="1 11" className="stroke-fg-muted" />
      ) : null}
    </g>
  );
}

/** Circular badge with a small pill label underneath (count, score or ETA). */
export function MapMarker({
  x,
  y,
  icon: Icon,
  label,
  active = false,
}: {
  x: number;
  y: number;
  icon: LucideIcon;
  label: string;
  active?: boolean;
}) {
  const w = 16 + label.length * 7.4;
  return (
    <g transform={`translate(${x.toString()} ${y.toString()})`}>
      <circle
        r={active ? 23 : 20}
        className={active ? "fill-primary stroke-surface" : "fill-surface stroke-border-strong"}
        strokeWidth={active ? 3 : 1.5}
      />
      <Icon
        x={-10}
        y={-10}
        size={20}
        strokeWidth={1.75}
        className={active ? "stroke-on-primary" : "stroke-primary-text"}
      />
      <rect
        x={-w / 2}
        y={active ? 28 : 25}
        width={w}
        height={22}
        rx={11}
        className="fill-surface stroke-border"
      />
      <text
        x={0}
        y={active ? 43.5 : 40.5}
        textAnchor="middle"
        className="fill-fg text-caption font-semibold tabular-nums"
      >
        {label}
      </text>
    </g>
  );
}
