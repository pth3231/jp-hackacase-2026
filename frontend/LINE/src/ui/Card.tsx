import type { ReactNode } from "react";

import { cn } from "./cn";

export function Card({ floating = false, children }: { floating?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-lg bg-surface p-4",
        floating ? "shadow-float" : "border border-border shadow-card",
      )}
    >
      {children}
    </div>
  );
}
