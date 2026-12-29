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
import { AlertCircle, AlertTriangle, Check, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ToastKind = "error" | "warning" | "success";
type ToastItem = { id: number; message: string; kind: ToastKind };
type ToastActions = {
  error: (message: string) => void;
  warning: (message: string) => void;
  success: (message: string) => void;
};

const ToastContext = createContext<ToastActions | null>(null);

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

  const Icon =
    toast.kind === "error"
      ? AlertCircle
      : toast.kind === "warning"
        ? AlertTriangle
        : Check;

  return (
    <div
      role={toast.kind === "error" ? "alert" : "status"}
      className={cn(
        "toast-enter pointer-events-auto flex w-full items-start gap-3 rounded-lg border bg-background px-4 py-3 shadow-lg",
        toast.kind === "error"
          ? "border-destructive"
          : toast.kind === "success"
            ? "border-emerald-600/50"
            : "border-mark",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "mt-0.5 size-4 shrink-0",
          toast.kind === "error"
            ? "text-destructive"
            : toast.kind === "success"
              ? "text-emerald-700 dark:text-emerald-400"
              : "text-mark",
        )}
      />
      <p className="min-w-0 flex-1 text-sm leading-5">{toast.message}</p>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="-mt-1 -mr-1"
        aria-label="Dismiss notification"
        onClick={() => onDismiss(toast.id)}
      >
        <X />
      </Button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const addToast = useCallback((kind: ToastKind, message: string) => {
    if (!message.trim()) {
      return;
    }

    const id = nextId.current;
    nextId.current += 1;
    setToasts((current) =>
      [...current, { id, message: message.trim(), kind }].slice(-4),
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
    () => ({ error, warning, success }),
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
