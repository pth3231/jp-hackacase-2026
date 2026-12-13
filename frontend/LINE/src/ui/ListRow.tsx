import type { ReactNode } from "react";

import { toneText, type Tone } from "./tone";
import { cn } from "./cn";

export function ListRow({
  avatar,
  title,
  meta,
  note,
  status,
  trailing,
  active = false,
  onClick,
}: {
  avatar: ReactNode;
  title: string;
  meta: string;
  note?: string;
  status?: { text: string; tone: Tone };
  trailing?: ReactNode;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={active || undefined}
        className={cn(
          "flex min-h-row w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-(--duration-press) active:bg-sunken",
          active && "bg-primary-soft",
        )}
      >
        {avatar}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-row font-semibold">{title}</span>
          <span className="block text-meta text-fg-muted tabular-nums">
            {meta}
            {status ? (
              <>
                {" • "}
                <span className={cn("font-semibold", toneText[status.tone])}>{status.text}</span>
              </>
            ) : null}
          </span>
          {note ? (
            <span className="block truncate text-meta text-fg-muted tabular-nums">{note}</span>
          ) : null}
        </span>
        {trailing ? <span className="flex shrink-0 items-center gap-2">{trailing}</span> : null}
      </button>
    </li>
  );
}
