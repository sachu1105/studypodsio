import { lastDateToApply } from "@/components/content/key-dates";
import { ApplyCountdown } from "@/components/layout/apply-countdown";
import { todayIST } from "@/lib/ca/constants";
import { getSiteSettings } from "@/lib/content";

/**
 * One still line above the header. An announcement that is empty, or that mentions the last date to apply, is shown as
 * a countdown to the date in the key dates, so nobody has to edit it every day. Any other text shows as written.
 */
export async function AnnouncementBanner() {
  const { announcement, announcementActive, keyDatesMd } = await getSiteSettings();
  if (!announcementActive) return null;
  const text = announcement.trim();
  const last = lastDateToApply(keyDatesMd);
  if (last && (!text || mentions(text, last.day))) return <ApplyCountdown iso={last.iso} day={last.day} serverToday={todayIST()} />;
  if (!text) return null;
  return (
    <div role="region" aria-label="Announcement" className="border-b bg-primary-soft text-sm font-medium text-primary-soft-foreground">
      <p className="container-page flex min-h-10 items-center justify-center py-2 text-center text-balance">{text}</p>
    </div>
  );
}

/** "4 January" is also found as "4 Jan" and "4th January", but not inside "14 January". */
function mentions(text: string, day: string) {
  const [date, month] = day.split(" ");
  return new RegExp(`\\b${date}(?:st|nd|rd|th)?\\s+${month.slice(0, 3)}`, "i").test(text);
}
