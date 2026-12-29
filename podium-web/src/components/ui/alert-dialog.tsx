"use client";

import * as React from "react";
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { buttonVariants } from "@/components/ui/button";
import { MOTION_EASE } from "@/lib/motion";
import { cn } from "@/lib/utils";

type AlertDialogState = {
  open: boolean;
  present: boolean;
  reduceMotion: boolean;
  finishExit: () => void;
};

const AlertDialogStateContext = React.createContext<AlertDialogState | null>(
  null,
);
const EXIT_EASE = [0.8, 0, 0.6, 1] as const;
const EXIT_DURATION = 0.15;

function AlertDialog({
  open: controlledOpen,
  defaultOpen,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Root>) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(
    defaultOpen ?? false,
  );
  const [retainedOpen, setRetainedOpen] = React.useState(false);
  const reduceMotion = Boolean(useReducedMotion());
  const open = controlledOpen ?? uncontrolledOpen;
  const present = open || retainedOpen;
  const finishExit = React.useCallback(() => setRetainedOpen(false), []);

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      setRetainedOpen(!nextOpen);

      if (controlledOpen === undefined) {
        setUncontrolledOpen(nextOpen);
      }

      onOpenChange?.(nextOpen);
    },
    [controlledOpen, onOpenChange],
  );

  return (
    <AlertDialogStateContext.Provider
      value={{ open, present, reduceMotion, finishExit }}
    >
      <AlertDialogPrimitive.Root
        data-slot="alert-dialog"
        open={open}
        onOpenChange={handleOpenChange}
        {...props}
      />
    </AlertDialogStateContext.Provider>
  );
}

function AlertDialogTrigger({
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Trigger>) {
  return (
    <AlertDialogPrimitive.Trigger data-slot="alert-dialog-trigger" {...props} />
  );
}

function AlertDialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Overlay>) {
  return (
    <AlertDialogPrimitive.Overlay
      data-slot="alert-dialog-overlay"
      className={cn("fixed inset-0 z-50 bg-black/40", className)}
      {...props}
    />
  );
}

function AlertDialogContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Content>) {
  const state = React.useContext(AlertDialogStateContext);

  if (!state) {
    throw new Error("AlertDialogContent must be used within AlertDialog");
  }

  return (
    <AlertDialogPrimitive.Portal forceMount>
      {state.present ? <AlertDialogOverlay forceMount /> : null}
      <AnimatePresence initial={false} onExitComplete={state.finishExit}>
        {state.open ? (
          <AlertDialogPrimitive.Content
            key="alert-dialog-content"
            {...props}
            asChild
            forceMount
          >
            <motion.div
              data-slot="alert-dialog-content"
              className={cn(
                "fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100svh-2rem)] w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-lg border border-border bg-background p-5 sm:p-6",
                className,
              )}
              style={{ transformOrigin: "center" }}
              initial={state.reduceMotion ? false : { scaleY: 0 }}
              animate={{ scaleY: 1 }}
              exit={
                state.reduceMotion
                  ? { scaleY: 1 }
                  : {
                      scaleY: 0,
                      transition: {
                        duration: EXIT_DURATION,
                        ease: EXIT_EASE,
                      },
                    }
              }
              transition={{
                duration: state.reduceMotion ? 0 : 0.2,
                ease: MOTION_EASE,
              }}
            >
              {children}
            </motion.div>
          </AlertDialogPrimitive.Content>
        ) : null}
      </AnimatePresence>
    </AlertDialogPrimitive.Portal>
  );
}

function AlertDialogHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn("flex flex-col gap-2 text-left", className)}
      {...props}
    />
  );
}

function AlertDialogFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

function AlertDialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Title>) {
  return (
    <AlertDialogPrimitive.Title
      data-slot="alert-dialog-title"
      className={cn("text-lg font-semibold", className)}
      {...props}
    />
  );
}

function AlertDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Description>) {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      className={cn("text-sm leading-6 text-muted-foreground", className)}
      {...props}
    />
  );
}

function AlertDialogAction({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Action>) {
  return (
    <AlertDialogPrimitive.Action
      className={cn(buttonVariants(), className)}
      {...props}
    />
  );
}

function AlertDialogCancel({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Cancel>) {
  return (
    <AlertDialogPrimitive.Cancel
      className={cn(buttonVariants({ variant: "outline" }), className)}
      {...props}
    />
  );
}

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
};
