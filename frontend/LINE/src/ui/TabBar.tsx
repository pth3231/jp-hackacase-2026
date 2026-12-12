import { cn } from "./cn";
import type { LucideIcon } from "./icons";

export type Tab = { id: string; label: string; icon: LucideIcon };

export function TabBar({
  tabs,
  active,
  onSelect,
}: {
  tabs: Tab[];
  active: string;
  onSelect: (id: string) => void;
}) {
  return (
    <nav
      aria-label="Main"
      className="absolute inset-x-0 bottom-0 z-bar border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="grid h-tabbar grid-flow-col auto-cols-fr">
        {tabs.map(({ id, label, icon: Icon }) => {
          const on = id === active;
          return (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={on ? "page" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onSelect(id);
                }}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-0.5 text-caption font-semibold transition-colors duration-(--duration-press) active:bg-sunken",
                  on ? "text-primary-text" : "text-fg-muted",
                )}
              >
                <Icon size={24} strokeWidth={on ? 2.25 : 1.75} aria-hidden="true" />
                {label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
