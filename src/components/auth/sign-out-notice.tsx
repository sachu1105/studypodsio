"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";

/** Confirms a sign-out: the signOut action lands on /?signed-out=1 (or =failed). Needs a Suspense boundary. */
export function SignOutNotice() {
  const result = useSearchParams().get("signed-out");

  useEffect(() => {
    if (!result) return;
    // Drop the param so a refresh or a shared link doesn't show the message again.
    const url = new URL(window.location.href);
    url.searchParams.delete("signed-out");
    window.history.replaceState(null, "", url);

    // Next tick: on a full page load the Toaster may not be listening yet.
    setTimeout(() => {
      if (result === "1") {
        toast.success("You're signed out", { id: "signed-out", description: "Sign in again any time to see your progress." });
      } else {
        toast.error("Couldn't sign you out. Please try again.", { id: "signed-out" });
      }
    }, 0);
  }, [result]);

  return null;
}
