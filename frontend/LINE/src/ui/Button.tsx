import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "./cn";
import { Spinner } from "./states";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-on-primary active:bg-primary-pressed",
  secondary: "bg-primary-soft text-primary-text active:bg-blue-100",
  ghost: "bg-transparent text-primary-text active:bg-primary-soft",
  danger: "bg-danger text-on-danger active:bg-red-700",
};

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> & {
  variant?: ButtonVariant;
  size?: "md" | "lg";
  full?: boolean;
  loading?: boolean;
  icon?: ReactNode;
};

export function Button({
  variant = "primary",
  size = "md",
  full = false,
  loading = false,
  icon,
  disabled,
  children,
  type = "button",
  ...rest
}: Props) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex select-none items-center justify-center gap-2 rounded-md font-semibold",
        "transition-[transform,background-color] duration-(--duration-press) ease-out active:scale-[0.98]",
        "disabled:cursor-not-allowed disabled:bg-sunken disabled:text-fg-muted disabled:active:scale-100",
        size === "lg" ? "min-h-14 px-6 text-row" : "min-h-tap px-5 text-body",
        full && "w-full",
        variants[variant],
      )}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  children,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "aria-label"> & {
  label: string;
}) {
  return (
    <button
      {...rest}
      type="button"
      aria-label={label}
      className="grid size-tap place-items-center rounded-pill text-fg transition-colors duration-(--duration-press) active:bg-sunken"
    >
      {children}
    </button>
  );
}
