"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { ArrowLeft, LoaderCircle, Mail } from "lucide-react";
import { toast } from "sonner";
import {
  sendEmailCode,
  signInWithGoogle,
  verifyEmailCode,
  type AuthState,
} from "@/app/(auth)/login/actions";
import { GoogleIcon } from "@/components/auth/google-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initial: AuthState = { status: "idle" };

function SubmitButton({ children, pendingText }: { children: React.ReactNode; pendingText: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending} aria-disabled={pending}>
      {pending ? (
        <>
          <LoaderCircle className="animate-spin" /> {pendingText}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

function GoogleButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" size="lg" className="w-full" disabled={pending}>
      {pending ? <LoaderCircle className="animate-spin" /> : <GoogleIcon className="size-5" />}
      Continue with Google
    </Button>
  );
}

function ErrorText({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-danger-soft-foreground">
      {message}
    </p>
  );
}

export function LoginForm({
  next,
  initialError,
  emailCode,
}: {
  next: string;
  initialError?: string;
  /** Local Supabase stack only: also offer email-code sign-in (codes arrive in Mailpit). */
  emailCode: boolean;
}) {
  const [onCodeStep, setOnCodeStep] = useState(false);

  return (
    <div className="space-y-6">
      {!onCodeStep && (
        <form action={signInWithGoogle} className="space-y-3">
          <input type="hidden" name="next" value={next} />
          <GoogleButton />
          {!emailCode && <ErrorText id="login-error" message={initialError} />}
        </form>
      )}
      {emailCode && <EmailCodeLogin next={next} initialError={initialError} onCodeStep={setOnCodeStep} />}
    </div>
  );
}

function EmailCodeLogin({
  next,
  initialError,
  onCodeStep: reportCodeStep,
}: {
  next: string;
  initialError?: string;
  onCodeStep: (onCodeStep: boolean) => void;
}) {
  const [sendState, sendAction] = useActionState(sendEmailCode, initial);
  const [verifyState, verifyAction] = useActionState(verifyEmailCode, initial);
  const [email, setEmail] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const onCodeStep = useRef(false);

  useEffect(() => {
    if (sendState.status === "code-sent") {
      if (onCodeStep.current) toast.success("A new code is on its way.");
      onCodeStep.current = true;
      setEmail(sendState.email);
    } else if (sendState.status === "error" && onCodeStep.current) {
      toast.error(sendState.message);
    }
  }, [sendState]);

  useEffect(() => {
    reportCodeStep(Boolean(email));
    if (email) codeRef.current?.focus();
  }, [email, reportCodeStep]);

  if (email) {
    const error = verifyState.status === "error" ? verifyState.message : undefined;
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <div className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
            <Mail className="size-5" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-medium tracking-tight">Check your email</h2>
          <p className="text-muted-foreground">
            We sent a sign-in code to <span className="font-medium text-foreground">{email}</span>.
          </p>
        </div>

        <form action={verifyAction} className="space-y-4" noValidate>
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="next" value={next} />
          <div className="space-y-2">
            <Label htmlFor="token">Sign-in code</Label>
            <Input
              ref={codeRef}
              id="token"
              name="token"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d*"
              maxLength={10}
              placeholder="123456"
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "token-error" : undefined}
              className="h-12 text-center font-mono text-xl tracking-[0.4em]"
            />
            <ErrorText id="token-error" message={error} />
          </div>
          <SubmitButton pendingText="Verifying…">Verify and sign in</SubmitButton>
        </form>

        <div className="flex items-center justify-between text-sm">
          <button
            type="button"
            onClick={() => {
              onCodeStep.current = false;
              setEmail(null);
            }}
            className="inline-flex min-h-10 items-center gap-1.5 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Use a different email
          </button>
          <form action={sendAction}>
            <input type="hidden" name="email" value={email} />
            <ResendButton />
          </form>
        </div>
      </div>
    );
  }

  const sendError = sendState.status === "error" ? sendState.message : initialError;

  return (
    <>
      <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or, on the local stack
        <span className="h-px flex-1 bg-border" />
      </div>

      <form action={sendAction} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            required
            defaultValue={sendState.status === "error" ? sendState.email : undefined}
            aria-invalid={Boolean(sendError)}
            aria-describedby={sendError ? "email-error" : "email-hint"}
          />
          {sendError ? (
            <ErrorText id="email-error" message={sendError} />
          ) : (
            <p id="email-hint" className="text-sm text-muted-foreground">
              Development only: the code arrives in Mailpit.
            </p>
          )}
        </div>
        <SubmitButton pendingText="Sending code…">Email me a code</SubmitButton>
      </form>
    </>
  );
}

function ResendButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="min-h-10 font-medium text-primary hover:underline disabled:opacity-50"
    >
      {pending ? "Sending…" : "Resend code"}
    </button>
  );
}
