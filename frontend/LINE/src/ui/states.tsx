import type { ReactNode } from "react";

import { cn } from "./cn";
import type { LucideIcon } from "./icons";

export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={cn("size-5 motion-safe:animate-spin", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="9" className="opacity-25" />
      <path d="M21 12a9 9 0 0 0-9-9" />
    </svg>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("rounded-md bg-sunken motion-safe:animate-pulse", className)}
    />
  );
}

export function SkeletonRow() {
  return (
    <li className="flex items-center gap-3 px-4 py-3" aria-hidden="true">
      <Skeleton className="size-11 rounded-pill" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3.5 w-1/2" />
      </div>
    </li>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-8 py-12 text-center">
      <span className="mb-1 grid size-14 place-items-center rounded-pill bg-primary-soft text-primary-text">
        <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <h2 className="text-heading font-semibold">{title}</h2>
      <p className="text-body text-fg-muted">{body}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
