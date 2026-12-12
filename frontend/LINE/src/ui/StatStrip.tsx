import type { LucideIcon } from "./icons";

export type Stat = { icon: LucideIcon; value: string; label: string };

/** Bordered strip of up to 3 icon + value cells. */
export function StatStrip({ items, label }: { items: Stat[]; label: string }) {
  return (
    <ul
      aria-label={label}
      className="grid grid-flow-col auto-cols-fr divide-x divide-border rounded-md border border-border bg-canvas"
    >
      {items.map(({ icon: Icon, value, label: l }) => (
        <li key={l} className="flex flex-col items-center gap-0.5 px-2 py-3">
          <Icon size={20} strokeWidth={1.75} aria-hidden="true" className="text-primary-text" />
          <span className="text-row font-semibold tabular-nums">{value}</span>
          <span className="text-caption text-fg-muted">{l}</span>
        </li>
      ))}
    </ul>
  );
}
