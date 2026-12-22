import { ChevronDown } from "lucide-react";
import { MarkdownContent } from "@/components/content/markdown";
import { splitSections } from "@/lib/markdown";

/** Topic notes: intro paragraph, then each "## " section as a native, accessible accordion item. */
export function Notes({ markdown }: { markdown: string }) {
  const { intro, sections } = splitSections(markdown);

  if (!intro && sections.length === 0) {
    return <p className="text-muted-foreground">Notes for this topic are being written. Check back soon.</p>;
  }

  return (
    <div className="reading text-[1.0625rem] sm:text-[1.125rem]">
      {intro && <MarkdownContent className="mb-6">{intro}</MarkdownContent>}
      {sections.length > 0 && (
        <div className="divide-y overflow-hidden rounded-xl border bg-card">
          {sections.map((sec, i) => (
            <details key={sec.id} id={sec.id} open={i === 0} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 font-sans font-semibold transition-colors select-none hover:bg-muted/50 sm:px-5 [&::-webkit-details-marker]:hidden">
                <span className="flex-1 text-[1.0625rem] leading-snug">{sec.title}</span>
                <ChevronDown
                  className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="px-4 pt-1 pb-5 sm:px-5">
                <MarkdownContent>{sec.body}</MarkdownContent>
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
