"use client";

import { useEffect, useRef } from "react";
import { useSyllabusProgress } from "@/components/syllabus/progress";

const storageKey = (subjectId: string) => `syllabus-open:${subjectId}`;

function readChoice(subjectId: string) {
  try {
    return sessionStorage.getItem(storageKey(subjectId));
  } catch {
    return null; // storage can be blocked
  }
}

/**
 * One subject of the syllabus. It arrives closed, and opens by itself in three cases: a link points at it
 * (`#subject-…`, `#descriptive`), the student opened it earlier in this tab, so Back from a topic keeps their place,
 * or it holds the signed-in student's next topic.
 */
export function SubjectDetails({
  subjectId,
  anchors,
  topicIds,
  className,
  children,
}: {
  subjectId: string;
  /** Every id a link may use for this subject. The first one is the id of this element. */
  anchors: string[];
  topicIds: string[];
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const { loaded, nextTopicId } = useSyllabusProgress();
  const anchorList = anchors.join(" ");

  useEffect(() => {
    const openIf = (hash: string) => {
      if (hash && anchorList.split(" ").includes(hash.slice(1))) ref.current!.open = true;
    };
    openIf(window.location.hash);
    if (readChoice(subjectId) === "1") ref.current!.open = true;

    // A link on this same page (the footer's) changes the address without a hashchange event, so watch the clicks.
    const onClick = (e: MouseEvent) => openIf((e.target as Element).closest?.("a")?.hash ?? "");
    const onHash = () => openIf(window.location.hash);
    document.addEventListener("click", onClick, true);
    window.addEventListener("hashchange", onHash);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("hashchange", onHash);
    };
  }, [subjectId, anchorList]);

  const isCurrent = Boolean(loaded?.signedIn && nextTopicId && topicIds.includes(nextTopicId));
  useEffect(() => {
    // Leave it alone if the student has closed it, or if a link brought them to a certain subject.
    if (isCurrent && readChoice(subjectId) === null && !window.location.hash)
      ref.current!.open = true;
  }, [isCurrent, subjectId]);

  return (
    <details
      ref={ref}
      id={anchors[0]}
      className={className}
      onClick={(e) => {
        if (!(e.target as Element).closest("summary")) return;
        try {
          // The click is about to flip it.
          sessionStorage.setItem(storageKey(subjectId), ref.current!.open ? "0" : "1");
        } catch {}
      }}
    >
      {children}
    </details>
  );
}
