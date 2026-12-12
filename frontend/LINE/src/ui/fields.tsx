import type { InputHTMLAttributes } from "react";

import { Search } from "./icons";

export function SearchInput({
  label,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "type"> & { label: string }) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <input
        {...rest}
        type="search"
        className="h-12 w-full rounded-md border border-transparent bg-sunken pl-4 pr-12 text-body text-fg placeholder:text-fg-muted focus:border-primary focus:bg-surface focus:outline-none"
      />
      <Search
        aria-hidden="true"
        size={20}
        strokeWidth={1.75}
        className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-fg-muted"
      />
    </label>
  );
}
