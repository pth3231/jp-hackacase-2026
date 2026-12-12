import { cn } from "./cn";

const initials = (name: string): string =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");

/** Neutral placeholder badge (no brand logos). Decorative: the name sits beside it. */
export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-pill bg-primary-soft font-semibold text-primary-text",
        size === "sm" && "size-8 text-caption",
        size === "md" && "size-11 text-meta",
        size === "lg" && "size-14 text-row",
      )}
    >
      {initials(name)}
    </span>
  );
}
