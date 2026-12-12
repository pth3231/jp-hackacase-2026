import type { ReactNode } from "react";

import { cn } from "./cn";
import { ChevronDown, SlidersHorizontal } from "./icons";

const chip =
  "inline-flex min-h-tap shrink-0 select-none items-center gap-1.5 rounded-md border px-3.5 text-meta font-semibold transition-colors duration-(--duration-press)";

/** Outlined dropdown trigger. The menu itself is app-specific; this is the control. */
export function DropdownChip({ value, onClick }: { value: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      aria-haspopup="listbox"
      aria-expanded="false"
      onClick={onClick}
      className={cn(chip, "border-border-strong bg-surface text-fg active:bg-sunken")}
    >
      {value}
      <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

export function FilterChip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        chip,
        selected
          ? "border-primary bg-primary-soft text-primary-text"
          : "border-border-strong bg-surface text-fg active:bg-sunken",
      )}
    >
      {children}
    </button>
  );
}

export function FilterButton({ count = 0, onClick }: { count?: number; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(chip, "border-border-strong bg-surface text-fg active:bg-sunken")}
    >
      <SlidersHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
      Filters
      {count > 0 ? (
        <span className="grid min-w-5 place-items-center rounded-pill bg-primary px-1 text-caption text-on-primary tabular-nums">
          {count}
        </span>
      ) : null}
    </button>
  );
}

/** Labelled, horizontally scrolling row: "Show me:" [chip] [chip] ... */
export function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="shrink-0 text-meta font-semibold text-fg-muted">{label}</span>
      <div className="-mr-4 flex gap-2 overflow-x-auto pr-4 [scrollbar-width:none]">{children}</div>
    </div>
  );
}
