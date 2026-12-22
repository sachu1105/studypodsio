"use client";

import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronsUpDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

export type SelectOption = { value: string; label: string };

/** Radix forbids "" as an item value; "All …" options use this stand-in and submit "" again. */
const EMPTY = "__empty__";

/**
 * A styled listbox that replaces native <select>. Works controlled (value + onValueChange) or uncontrolled
 * (defaultValue). With `name` it submits through a hidden input, so it drops into plain GET forms and server
 * actions exactly like a native select.
 */
export function Select({
  options,
  value,
  defaultValue,
  onValueChange,
  name,
  placeholder = "Select…",
  emptyLabel,
  id,
  size = "md",
  disabled,
  required,
  invalid,
  className,
  contentClassName,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
}: {
  options: SelectOption[];
  value?: string;
  defaultValue?: string | null;
  onValueChange?: (value: string) => void;
  name?: string;
  placeholder?: string;
  /** Adds a first option meaning "no filter" (value ""), e.g. "All topics". */
  emptyLabel?: string;
  id?: string;
  size?: "sm" | "md";
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  className?: string;
  contentClassName?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
}) {
  const [inner, setInner] = React.useState(defaultValue ?? "");
  const current = value ?? inner;
  const radixValue = current === "" ? (emptyLabel !== undefined ? EMPTY : "") : current;
  // Rendered by us rather than Radix, so the label is in the server HTML (Radix fills it only after hydration).
  const selectedLabel =
    current === "" ? emptyLabel : options.find((o) => o.value === current)?.label;

  const handleChange = (v: string) => {
    const next = v === EMPTY ? "" : v;
    if (value === undefined) setInner(next);
    onValueChange?.(next);
  };

  return (
    <>
      {name && <input type="hidden" name={name} value={current} />}
      <SelectPrimitive.Root value={radixValue} onValueChange={handleChange} disabled={disabled} required={required}>
        <SelectPrimitive.Trigger
          id={id}
          aria-label={ariaLabel}
          aria-describedby={ariaDescribedBy}
          aria-invalid={invalid || undefined}
          className={cn(
            "group flex w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left text-foreground transition-[border-color,box-shadow,background-color]",
            "hover:border-ring/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none",
            "data-[state=open]:border-ring data-[state=open]:ring-3 data-[state=open]:ring-ring/20",
            "data-[placeholder]:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger",
            size === "sm" ? "h-10 text-sm" : "h-11 text-base",
            className,
          )}
        >
          <span className="min-w-0 truncate">
            <SelectPrimitive.Value placeholder={placeholder}>{selectedLabel}</SelectPrimitive.Value>
          </span>
          <SelectPrimitive.Icon asChild>
            <ChevronsUpDown
              className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
              aria-hidden="true"
            />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>

        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={6}
            collisionPadding={12}
            className={cn(
              "relative z-50 max-h-[min(var(--radix-select-content-available-height),20rem)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl shadow-black/10",
              "origin-[var(--radix-select-content-transform-origin)] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
              "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
              "data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1",
              contentClassName,
            )}
          >
            <SelectPrimitive.ScrollUpButton className="flex h-7 items-center justify-center text-muted-foreground">
              <ChevronUp className="size-4" aria-hidden="true" />
            </SelectPrimitive.ScrollUpButton>
            <SelectPrimitive.Viewport className="p-1.5">
              {emptyLabel !== undefined && (
                <>
                  <SelectItem value={EMPTY}>{emptyLabel}</SelectItem>
                  {options.length > 0 && <SelectPrimitive.Separator className="-mx-1.5 my-1.5 h-px bg-border" />}
                </>
              )}
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectPrimitive.Viewport>
            <SelectPrimitive.ScrollDownButton className="flex h-7 items-center justify-center text-muted-foreground">
              <ChevronDown className="size-4" aria-hidden="true" />
            </SelectPrimitive.ScrollDownButton>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </>
  );
}

function SelectItem({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <SelectPrimitive.Item
      value={value}
      className={cn(
        "relative flex min-h-10 cursor-default items-center rounded-lg py-2 pr-9 pl-2.5 text-sm outline-none select-none transition-colors",
        "data-[highlighted]:bg-muted data-[state=checked]:font-medium data-[state=checked]:text-primary-soft-foreground",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      )}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-2.5 inline-flex items-center">
        <Check className="size-4 text-primary" aria-hidden="true" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}
