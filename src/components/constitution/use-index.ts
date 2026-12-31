"use client";

import { useCallback, useState } from "react";
import type { IndexEntry } from "@/lib/constitution/types";

let request: Promise<IndexEntry[]> | null = null;

function load() {
  request ??= fetch("/api/constitution").then((r) => {
    if (!r.ok) throw new Error(`Search data: ${r.status}`);
    return r.json() as Promise<IndexEntry[]>;
  });
  // A failed download must not stick: the next try starts again.
  request.catch(() => (request = null));
  return request;
}

/** The search data, downloaded once per visit, when `start` is first called. */
export function useConstitutionIndex() {
  const [index, setIndex] = useState<IndexEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const start = useCallback(() => {
    setFailed(false);
    load().then(setIndex, () => setFailed(true));
  }, []);
  return { index, failed, start };
}
