"use client";

import { LoaderCircle } from "lucide-react";
import { createContext, useActionState, useContext, useEffect, useId, useRef } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, type SelectOption } from "@/components/ui/select";
import type { ActionState } from "@/lib/admin/action";
import { cn } from "@/lib/utils";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

const ErrorsContext = createContext<Record<string, string>>({});

/** Form bound to an admin server action: shows field errors inline and the message as a toast. */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  onSuccess,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
}) {
  const failed = useRef(false);
  const [state, formAction] = useActionState(async (prev: ActionState, formData: FormData) => {
    const next = await action(prev, formData);
    failed.current = next?.ok === false;
    return next;
  }, {} as ActionState);
  const formRef = useRef<HTMLFormElement>(null);

  // React clears a form after its action. When saving failed, keep what was typed. A plain listener, because React
  // doesn't deliver its own onReset for this reset.
  useEffect(() => {
    const form = formRef.current;
    const keep = (e: Event) => {
      if (failed.current) e.preventDefault();
      // Dropdowns listen for the reset too, and would go back to what they showed when the page opened.
      if (failed.current || !resetOnSuccess) e.stopImmediatePropagation();
    };
    form?.addEventListener("reset", keep, { capture: true });
    return () => form?.removeEventListener("reset", keep, { capture: true });
  }, [resetOnSuccess]);

  useEffect(() => {
    if (!state.ts) return;
    if (state.ok) {
      if (state.message) toast.success(state.message);
      if (resetOnSuccess) formRef.current?.reset();
      onSuccess?.();
    } else if (state.message) {
      toast.error(state.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ts]);

  return (
    <ErrorsContext.Provider value={state.errors ?? {}}>
      <form ref={formRef} action={formAction} className={className} noValidate>
        {children}
      </form>
    </ErrorsContext.Provider>
  );
}

export function useFieldError(name: string) {
  return useContext(ErrorsContext)[name];
}

function FieldShell({
  id,
  label,
  hint,
  error,
  children,
  className,
}: {
  id: string;
  label: string;
  hint?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger-soft-foreground" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type TextFieldProps = Omit<React.ComponentProps<"input">, "name"> & {
  name: string;
  label: string;
  hint?: React.ReactNode;
};

export function TextField({ name, label, hint, className, ...props }: TextFieldProps) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
      <Input
        id={id}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        {...props}
      />
    </FieldShell>
  );
}

export const textareaClass =
  "flex w-full rounded-lg border border-input bg-card px-3.5 py-2.5 text-base leading-relaxed text-foreground transition-colors placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none aria-invalid:border-danger";

export function TextAreaField({
  name,
  label,
  hint,
  className,
  textareaClassName,
  ...props
}: Omit<React.ComponentProps<"textarea">, "name"> & {
  name: string;
  label: string;
  hint?: React.ReactNode;
  textareaClassName?: string;
}) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
      <textarea
        id={id}
        name={name}
        aria-invalid={Boolean(error)}
        className={cn(textareaClass, textareaClassName)}
        {...props}
      />
    </FieldShell>
  );
}

export const selectClass =
  "flex h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none aria-invalid:border-danger";

export function SelectField({
  name,
  label,
  hint,
  options,
  className,
  placeholder,
  emptyLabel,
  defaultValue,
  onValueChange,
  disabled,
  required,
}: {
  name: string;
  label: string;
  hint?: React.ReactNode;
  placeholder?: string;
  /** Adds a first choice with an empty value, e.g. "None". */
  emptyLabel?: string;
  options: SelectOption[];
  className?: string;
  defaultValue?: string | null;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
}) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
      <Select
        id={id}
        name={name}
        options={options}
        // Like a native <select>: with no placeholder, the first option starts selected.
        defaultValue={defaultValue ?? (placeholder === undefined ? options[0]?.value : undefined)}
        onValueChange={onValueChange}
        placeholder={placeholder ?? "Choose…"}
        emptyLabel={emptyLabel}
        disabled={disabled}
        required={required}
        invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
      />
    </FieldShell>
  );
}

export function CheckboxField({
  name,
  label,
  hint,
  defaultChecked,
  className,
}: {
  name: string;
  label: string;
  hint?: string;
  defaultChecked?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <input
        id={id}
        name={name}
        type="checkbox"
        defaultChecked={defaultChecked}
        className="mt-0.5 size-5 shrink-0 rounded accent-[var(--primary)]"
      />
      <div>
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}

export function SubmitButton({ children, pendingText, ...props }: ButtonProps & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || props.disabled} {...props}>
      {pending && <LoaderCircle className="animate-spin" />}
      {pending && pendingText ? pendingText : children}
    </Button>
  );
}

export function FormError() {
  const error = useFieldError("form");
  if (!error) return null;
  return (
    <p className="rounded-lg bg-danger-soft p-3 text-sm text-danger-soft-foreground" role="alert">
      {error}
    </p>
  );
}

/** Small inline form for one-click actions (toggle, delete) with optional confirmation. */
export function InlineAction({
  action,
  fields,
  children,
  confirm,
  variant = "ghost",
  size = "sm",
  className,
  title,
}: {
  action: Action;
  fields: Record<string, string>;
  children: React.ReactNode;
  confirm?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  title?: string;
}) {
  return (
    <ActionForm action={action} className="inline-flex">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <SubmitButton
        variant={variant}
        size={size}
        className={className}
        title={title}
        onClick={(e) => {
          if (confirm && !window.confirm(confirm)) e.preventDefault();
        }}
      >
        {children}
      </SubmitButton>
    </ActionForm>
  );
}
