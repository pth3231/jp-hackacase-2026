import { useCallback, useEffect, useRef, useState } from "react";

import { CircleAlert, CircleCheck, Navigation } from "./icons";

export type ToastTone = "success" | "info" | "danger";
export type ToastState = { message: string; tone: ToastTone; id: number };

export function useToast(duration = 3500) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const seq = useRef(0);

  const dismiss = useCallback(() => {
    clearTimeout(timer.current);
    setToast(null);
  }, []);
  const show = useCallback(
    (message: string, tone: ToastTone = "info") => {
      clearTimeout(timer.current);
      seq.current += 1;
      setToast({ message, tone, id: seq.current });
      timer.current = setTimeout(() => {
        setToast(null);
      }, duration);
    },
    [duration],
  );
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  return { toast, show, dismiss };
}

const icons = { success: CircleCheck, info: Navigation, danger: CircleAlert };

export function Toast({ toast }: { toast: ToastState | null }) {
  const Icon = toast ? icons[toast.tone] : null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute inset-x-3 top-[calc(env(safe-area-inset-top)+var(--spacing-topbar)+var(--spacing-nudge))] z-toast"
    >
      {toast && Icon ? (
        <p
          key={toast.id}
          className="mx-auto flex w-fit max-w-full items-center gap-2 rounded-md bg-fg px-4 py-3 text-body font-semibold text-surface shadow-float motion-safe:animate-[toast-in_var(--duration-fade)_var(--ease-out)]"
        >
          <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
          {toast.message}
        </p>
      ) : null}
    </div>
  );
}
