"use client";

import { useCallback, useEffect, useState } from "react";

/** Chrome's install event (Android, desktop Chrome and Edge). Not in TypeScript's DOM types. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __installPrompt?: InstallPromptEvent | null;
  }
}

export type InstallState = {
  /** False until the browser has been checked (always false on the server). */
  ready: boolean;
  /** Running as the installed app, or installed just now. */
  installed: boolean;
  /** The browser can show its own install dialog. */
  canPrompt: boolean;
  platform: "ios" | "android" | "desktop";
};

function detectPlatform(): InstallState["platform"] {
  const ua = navigator.userAgent;
  // iPadOS calls itself a Mac; only the touch screen gives it away.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /Android/.test(ua) ? "android" : "desktop";
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function useInstall() {
  const [state, setState] = useState<InstallState>({
    ready: false,
    installed: false,
    canPrompt: false,
    platform: "desktop",
  });

  useEffect(() => {
    const sync = () =>
      setState((s) => ({
        ready: true,
        installed: s.installed || isStandalone(),
        canPrompt: Boolean(window.__installPrompt),
        platform: detectPlatform(),
      }));
    const onInstalled = () => {
      window.__installPrompt = null;
      setState((s) => ({ ...s, installed: true, canPrompt: false }));
    };
    sync();
    window.addEventListener("installpromptready", sync);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("installpromptready", sync);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  /** Opens the browser's install dialog. False when there is none, so the caller can show the steps instead. */
  const promptInstall = useCallback(async () => {
    const event = window.__installPrompt;
    if (!event) return false;
    // Each event works once; Chrome sends a new one if the visitor can still install.
    window.__installPrompt = null;
    try {
      await event.prompt();
      await event.userChoice;
    } catch {
      return false;
    } finally {
      setState((s) => ({ ...s, canPrompt: Boolean(window.__installPrompt) }));
    }
    return true;
  }, []);

  return { ...state, promptInstall };
}
