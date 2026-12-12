import type { ReactNode } from "react";

/** Floating app bar that sits on the map as a card. */
export function TopBar({
  title,
  leading,
  trailing,
}: {
  title: string;
  leading?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-bar px-3 pt-[calc(env(safe-area-inset-top)+var(--spacing-inset))]">
      <div className="pointer-events-auto flex h-12 items-center gap-1 rounded-lg bg-surface px-1 shadow-float">
        {leading}
        <h1 className="min-w-0 flex-1 truncate px-3 text-heading font-semibold">{title}</h1>
        {trailing}
      </div>
    </header>
  );
}
