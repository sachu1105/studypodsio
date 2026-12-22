import { Megaphone } from "lucide-react";
import { getSiteSettings } from "@/lib/content";

/** Copies per half of the track: enough that one half is wider than any screen, so the loop never shows a gap. */
const REPEAT = 4;

export async function AnnouncementBanner() {
  const { announcement, announcementActive } = await getSiteSettings();
  const text = announcement.trim();
  if (!announcementActive || !text) return null;

  // ~55px/s whatever the message length, so long messages don't race past.
  const seconds = Math.max(16, Math.round((text.length * 7.5 + 64) * REPEAT / 55));

  const half = (
    <div className="flex shrink-0 items-center">
      {Array.from({ length: REPEAT }, (_, i) => (
        <span key={i} className="flex items-center gap-2.5 px-8 whitespace-nowrap">
          <Megaphone className="size-4 shrink-0" aria-hidden="true" />
          {text}
          <span className="ml-8 size-1 rounded-full bg-current opacity-50" />
        </span>
      ))}
    </div>
  );

  return (
    <div
      role="region"
      aria-label="Announcement"
      className="group relative overflow-hidden border-b bg-primary-soft text-sm font-medium text-primary-soft-foreground [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]"
    >
      <p className="sr-only">{text}</p>
      {/* Two identical halves slide left by exactly one half, so the loop is seamless. Hover to pause. */}
      <div
        aria-hidden="true"
        style={{ "--marquee-duration": `${seconds}s` } as React.CSSProperties}
        className="flex w-max animate-marquee py-2.5 group-hover:[animation-play-state:paused] motion-reduce:animate-none"
      >
        {half}
        {half}
      </div>
    </div>
  );
}
