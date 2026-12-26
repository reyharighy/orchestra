"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

type ToastKind = "error" | "warning" | "success";

type ToastItem = {
  id: number;
  message: string;
  kind: ToastKind;
};

type ToastActions = {
  error: (message: string) => void;
  warning: (message: string) => void;
  success: (message: string) => void;
};

const ToastContext = createContext<ToastActions | null>(null);

function ToastIcon({ kind }: { kind: ToastKind }) {
  if (kind === "success") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="mt-0.5 size-4 shrink-0 text-emerald-600"
      >
        <circle cx="10" cy="10" r="8" />
        <path d="m6.5 10.2 2.3 2.3 4.7-4.8" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className={
        kind === "error"
          ? "mt-0.5 size-4 shrink-0 text-red-600"
          : "mt-0.5 size-4 shrink-0 text-amber-600"
      }
    >
      <circle cx="10" cy="10" r="8" />
      <path d="M10 6v4.5" strokeLinecap="round" />
      <circle cx="10" cy="13.5" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: number) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(toast.id), 6000);
    return () => window.clearTimeout(timer);
  }, [onDismiss, toast.id]);

  const borderClass =
    toast.kind === "error"
      ? "border-red-200"
      : toast.kind === "success"
        ? "border-emerald-200"
        : "border-amber-200";

  return (
    <div
      role={toast.kind === "error" ? "alert" : "status"}
      className={`toast-enter pointer-events-auto flex w-full items-start gap-3 rounded-xl border bg-white px-4 py-3 text-slate-900 shadow-lg ${borderClass}`}
    >
      <ToastIcon kind={toast.kind} />
      <p className="min-w-0 flex-1 text-sm leading-5">{toast.message}</p>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => onDismiss(toast.id)}
        className="-mr-1 -mt-1 flex size-6 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="size-3.5"
        >
          <path d="m5 5 10 10M15 5 5 15" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const addToast = useCallback((kind: ToastKind, message: string) => {
    if (!message.trim()) return;

    const id = nextId.current;
    nextId.current += 1;
    setToasts((current) =>
      [...current, { id, kind, message: message.trim() }].slice(-4),
    );
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const error = useCallback(
    (message: string) => addToast("error", message),
    [addToast],
  );
  const warning = useCallback(
    (message: string) => addToast("warning", message),
    [addToast],
  );
  const success = useCallback(
    (message: string) => addToast("success", message),
    [addToast],
  );

  const value = useMemo(
    () => ({ error, success, warning }),
    [error, success, warning],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="region"
        aria-label="Notifications"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-4 z-[100] mx-auto flex w-full max-w-md flex-col gap-2 px-4 sm:right-4 sm:left-auto sm:mx-0"
      >
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastActions {
  const actions = useContext(ToastContext);

  if (!actions) {
    throw new Error("useToast must be used within ToastProvider.");
  }

  return actions;
}
