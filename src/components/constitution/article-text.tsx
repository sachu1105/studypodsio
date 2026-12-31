import { cn } from "@/lib/utils";

const INDENT = ["", "ml-5 sm:ml-8", "ml-10 sm:ml-16"];

/** The official text, one clause per line. Clauses Parliament removed are printed as stars: say so instead. */
export function ArticleText({ body }: { body: [number, string][] }) {
  return (
    <div className="space-y-3 text-[1.0625rem] leading-relaxed">
      {body.map(([level, text], i) => {
        const removed = /^(\([0-9a-zA-Z]+\))?\s*(\*\s*){3,}$/.exec(text);
        const [, label, rest] = /^(\([0-9a-zA-Z]{1,5}\))\s*([\s\S]*)$/.exec(text) ?? [];
        return (
          <p key={i} className={cn("break-words", INDENT[Math.min(level, 2)], removed && "text-muted-foreground")}>
            {removed ? (
              <>{removed[1] ?? ""} Removed.</>
            ) : label ? (
              <>
                <span className="font-medium text-primary tabular-nums">{label}</span> {rest}
              </>
            ) : (
              text
            )}
          </p>
        );
      })}
    </div>
  );
}
