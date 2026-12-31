import { cn } from "@/lib/utils";

/**
 * The mobile tab bar's own icons, on a 24px grid. One drawing gives both states: a thin outline, or a solid shape
 * with a soft gradient where `detail` is cut out in the bar's colour.
 */
const shapes = {
  home: {
    body: "M10.6 2.9a2.2 2.2 0 0 1 2.8 0l6.3 5.1A3.4 3.4 0 0 1 21 10.65V18a3 3 0 0 1-3 3h-2.5a1 1 0 0 1-1-1v-3.5a2.5 2.5 0 0 0-5 0V20a1 1 0 0 1-1 1H6a3 3 0 0 1-3-3v-7.35A3.4 3.4 0 0 1 4.3 8Z",
    detail: "",
  },
  syllabus: {
    body: "M12 6.2C10.2 4.7 7.6 4 4.8 4A1.8 1.8 0 0 0 3 5.8v10.6a1.8 1.8 0 0 0 1.8 1.8c2.8 0 5.4.6 7.2 2 1.8-1.4 4.4-2 7.2-2a1.8 1.8 0 0 0 1.8-1.8V5.8A1.8 1.8 0 0 0 19.2 4c-2.8 0-5.4.7-7.2 2.2Z",
    detail: "M12 6.4v13.4",
  },
  papers: {
    body: "M7 3h7.2a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V18a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z",
    detail: "m8.4 13 2.5 2.5 4.7-5",
  },
  news: {
    body: "M6 4h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z",
    detail: "M7.2 8.4h9.6M7.2 12.2h3.6M7.2 15.7h3.6M14.2 12.2h2.6v3.5h-2.6Z",
  },
  articles: {
    body: "M11 3.3a2 2 0 0 1 2 0l7 4A2 2 0 0 1 21 9v1a1.2 1.2 0 0 1-1.2 1.2H19v5.6h.6A1.4 1.4 0 0 1 21 18.2v1.4A1.4 1.4 0 0 1 19.6 21H4.4A1.4 1.4 0 0 1 3 19.6v-1.4a1.4 1.4 0 0 1 1.4-1.4H5v-5.6h-.8A1.2 1.2 0 0 1 3 10V9a2 2 0 0 1 1-1.7Z",
    detail: "M9.5 11.5v5M14.5 11.5v5M11.9 7.6h.2",
  },
  account: {
    body: "M12 3a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9ZM12 14.4c4.3 0 7.5 1.9 7.5 4.4 0 1.4-1 2.2-2.5 2.2H7c-1.5 0-2.5-.8-2.5-2.2 0-2.5 3.2-4.4 7.5-4.4Z",
    detail: "",
  },
} as const;

export type TabIconName = keyof typeof shapes;

export function TabIcon({ name, active, className }: { name: TabIconName; active: boolean; className?: string }) {
  const { body, detail } = shapes[name];
  const gradient = `tab-icon-${name}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="color-mix(in oklab, var(--primary) 72%, var(--ink-from))" />
          <stop offset="1" stopColor="var(--primary-hover)" />
        </linearGradient>
      </defs>
      <path d={body} stroke="currentColor" strokeWidth={1.6} className={cn("transition-opacity duration-300", active && "opacity-0")} />
      <path d={body} fill={`url(#${gradient})`} className={cn("transition-opacity duration-300", !active && "opacity-0")} />
      {detail && (
        <path d={detail} strokeWidth={1.6} className={cn("transition-[stroke] duration-300", active ? "stroke-card" : "stroke-current")} />
      )}
    </svg>
  );
}
