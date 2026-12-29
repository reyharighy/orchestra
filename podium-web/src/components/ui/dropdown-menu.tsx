"use client";

import * as React from "react";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

type DropdownMenuOpenContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
};

const DropdownMenuOpenContext =
  React.createContext<DropdownMenuOpenContextValue | null>(null);

const TAP_SLOP_PX = 10;

type TouchPress = {
  pointerId: number;
  startX: number;
  startY: number;
  wasOpen: boolean;
};

function isTouchOrPen(pointerType: string) {
  return pointerType === "touch" || pointerType === "pen";
}

function DropdownMenu({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Root>) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const open = controlledOpen ?? uncontrolledOpen;

  const setOpen = React.useCallback(
    (nextOpen: boolean) => {
      if (controlledOpen === undefined) {
        setUncontrolledOpen(nextOpen);
      }
      onOpenChange?.(nextOpen);
    },
    [controlledOpen, onOpenChange],
  );

  return (
    <DropdownMenuOpenContext.Provider value={{ open, setOpen }}>
      <DropdownMenuPrimitive.Root
        data-slot="dropdown-menu"
        {...props}
        open={open}
        onOpenChange={setOpen}
      />
    </DropdownMenuOpenContext.Provider>
  );
}

function DropdownMenuTrigger({
  disabled,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Trigger>) {
  const menu = React.useContext(DropdownMenuOpenContext);
  const touchPressRef = React.useRef<TouchPress | null>(null);

  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    touchPressRef.current = null;
    onPointerDown?.(event);

    if (
      event.defaultPrevented ||
      disabled ||
      !event.isPrimary ||
      !isTouchOrPen(event.pointerType)
    ) {
      return;
    }

    touchPressRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      wasOpen: menu?.open ?? false,
    };

    // Radix opens the menu on pointerdown for every pointer type. On touch
    // and pen that makes a scroll starting on the trigger open the menu
    // immediately and lock the page. Skip Radix's pointerdown handler and
    // open on pointerup instead, only when the press ends as a tap.
    event.preventDefault();
  }

  function handlePointerUp(event: React.PointerEvent<HTMLButtonElement>) {
    onPointerUp?.(event);

    const press = touchPressRef.current;
    if (!press || press.pointerId !== event.pointerId) {
      return;
    }

    touchPressRef.current = null;

    if (
      event.defaultPrevented ||
      disabled ||
      press.wasOpen ||
      !menu ||
      Math.hypot(event.clientX - press.startX, event.clientY - press.startY) >
        TAP_SLOP_PX
    ) {
      return;
    }

    menu.setOpen(true);
  }

  function handlePointerCancel(event: React.PointerEvent<HTMLButtonElement>) {
    onPointerCancel?.(event);
    if (touchPressRef.current?.pointerId === event.pointerId) {
      touchPressRef.current = null;
    }
  }

  return (
    <DropdownMenuPrimitive.Trigger
      data-slot="dropdown-menu-trigger"
      {...props}
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    />
  );
}

function DropdownMenuContent({
  className,
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Content>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        className={cn(
          "z-50 min-w-40 overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg",
          className,
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item> & {
  inset?: boolean;
  variant?: "default" | "destructive";
  asChild?: boolean;
}) {
  return (
    <DropdownMenuPrimitive.Item
      asChild={asChild}
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      className={cn(
        "relative flex cursor-pointer select-none items-center gap-2 rounded-lg px-2 py-2 text-sm outline-none",
        "focus:bg-accent focus:text-accent-foreground data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground",
        "data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive",
        "data-[variant=destructive]:data-[highlighted]:bg-destructive/10 data-[variant=destructive]:data-[highlighted]:text-destructive",
        "data-[variant=destructive]:[&_svg]:text-destructive",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        inset && "pl-8",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuRadioGroup({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.RadioGroup>) {
  return (
    <DropdownMenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      {...props}
    />
  );
}

function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.RadioItem>) {
  return (
    <DropdownMenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      className={cn(
        "relative flex cursor-pointer select-none items-center gap-2 rounded-lg py-2 pr-2 pl-8 text-sm outline-none",
        "focus:bg-accent focus:text-accent-foreground data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="absolute left-2 flex size-4 items-center justify-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <Check className="size-4" />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.RadioItem>
  );
}

export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
};
