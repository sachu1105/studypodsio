import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

/*
 * Safe Markdown: raw HTML in the source is ignored (no rehype-raw), and react-markdown's default
 * URL transform drops javascript: and other unsafe links. Server component: no client JS.
 */

const components: Components = {
  h1: ({ node: _n, ...p }) => <h2 className="mt-8 mb-3 text-xl font-medium tracking-tight" {...p} />,
  h2: ({ node: _n, ...p }) => <h2 className="mt-8 mb-3 text-xl font-medium tracking-tight" {...p} />,
  h3: ({ node: _n, ...p }) => <h3 className="mt-6 mb-2 text-lg font-semibold" {...p} />,
  h4: ({ node: _n, ...p }) => <h4 className="mt-5 mb-2 font-semibold" {...p} />,
  p: ({ node: _n, ...p }) => <p className="my-4 first:mt-0 last:mb-0" {...p} />,
  ul: ({ node: _n, ...p }) => <ul className="my-4 list-disc space-y-1.5 pl-6 marker:text-muted-foreground" {...p} />,
  ol: ({ node: _n, ...p }) => <ol className="my-4 list-decimal space-y-1.5 pl-6 marker:text-muted-foreground" {...p} />,
  li: ({ node: _n, ...p }) => <li className="pl-1" {...p} />,
  strong: ({ node: _n, ...p }) => <strong className="font-semibold text-foreground" {...p} />,
  a: ({ node: _n, href, ...p }) => {
    const external = href ? /^https?:\/\//.test(href) : false;
    return (
      <a
        href={href}
        className="font-medium text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary"
        {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
        {...p}
      />
    );
  },
  blockquote: ({ node: _n, ...p }) => (
    <blockquote
      className="my-5 rounded-xl bg-primary-soft/60 px-4 py-3 text-primary-soft-foreground [&>p]:my-0"
      {...p}
    />
  ),
  code: ({ node: _n, className, ...p }) => (
    <code
      className={cn(
        "rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.875em]",
        className?.startsWith("language-") && "bg-transparent p-0",
        className,
      )}
      {...p}
    />
  ),
  pre: ({ node: _n, ...p }) => (
    <pre className="relative my-5 overflow-x-auto rounded-lg border bg-subtle p-4 text-sm leading-relaxed" {...p} />
  ),
  hr: () => <hr className="my-8 border-border" />,
  table: ({ node: _n, ...p }) => (
    <div className="relative my-5 overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-[0.9375rem]" {...p} />
    </div>
  ),
  thead: ({ node: _n, ...p }) => <thead className="bg-muted/70" {...p} />,
  th: ({ node: _n, ...p }) => (
    <th className="border-b px-3 py-2 text-left font-semibold whitespace-nowrap" {...p} />
  ),
  td: ({ node: _n, ...p }) => <td className="border-b px-3 py-2 align-top [tr:last-child_&]:border-b-0" {...p} />,
  img: ({ node: _n, alt, ...p }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt ?? ""} loading="lazy" className="my-5 h-auto max-w-full rounded-lg border" {...p} />
  ),
};

export function MarkdownContent({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("text-foreground/90 [overflow-wrap:anywhere]", className)}>
      <Markdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
        {children}
      </Markdown>
    </div>
  );
}
