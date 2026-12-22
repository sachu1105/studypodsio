"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type State = { signedIn: boolean; ids: Set<string> } | null;
type Ctx = { state: State; toggle: (id: string) => void };

const BookmarksContext = createContext<Ctx>({ state: null, toggle: () => {} });

/** Loads the user's saved items after hydration, so the pages themselves stay public and cached. */
export function BookmarksProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/ca/bookmarks", { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) return;
        const data = (await r.json()) as { signedIn: boolean; ids: string[] };
        setState({ signedIn: data.signedIn, ids: new Set(data.ids) });
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const stateRef = useRef<State>(null);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const toggle = useCallback((id: string) => {
    const current = stateRef.current;
    if (!current?.signedIn) return;
    const bookmarked = !current.ids.has(id);
    const apply = (on: boolean) =>
      setState((prev) => {
        if (!prev) return prev;
        const ids = new Set(prev.ids);
        if (on) ids.add(id);
        else ids.delete(id);
        return { ...prev, ids };
      });
    apply(bookmarked);
    fetch("/api/ca/bookmarks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, bookmarked }),
    })
      .then((r) => {
        if (!r.ok) throw new Error();
        toast.success(bookmarked ? "Saved to your bookmarks." : "Removed from your bookmarks.");
      })
      .catch(() => {
        apply(!bookmarked);
        toast.error("Couldn't update your bookmarks. Try again.");
      });
  }, []);

  return <BookmarksContext.Provider value={{ state, toggle }}>{children}</BookmarksContext.Provider>;
}

export function useBookmarks() {
  return useContext(BookmarksContext);
}

const buttonClass =
  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 print:hidden text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

export function BookmarkButton({ id, title }: { id: string; title: string }) {
  const { state, toggle } = useBookmarks();
  const pathname = usePathname();

  if (state && !state.signedIn) {
    return (
      <Link href={`/login?next=${encodeURIComponent(pathname)}`} className={buttonClass}>
        <Bookmark className="size-4" aria-hidden="true" />
        Save
        <span className="sr-only"> “{title}” (sign in)</span>
      </Link>
    );
  }

  const saved = state?.ids.has(id) ?? false;
  return (
    <button
      type="button"
      onClick={() => toggle(id)}
      disabled={!state}
      aria-pressed={saved}
      className={cn(buttonClass, saved && "text-primary hover:text-primary", !state && "opacity-60")}
    >
      {saved ? <BookmarkCheck className="size-4" aria-hidden="true" /> : <Bookmark className="size-4" aria-hidden="true" />}
      {saved ? "Saved" : "Save"}
      <span className="sr-only"> “{title}”</span>
    </button>
  );
}
