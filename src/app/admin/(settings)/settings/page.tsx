import { eq } from "drizzle-orm";
import { AnnouncementForm } from "@/components/admin/announcement-form";
import { KeyDatesEditor } from "@/components/admin/key-dates-editor";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { getDb, schema as s } from "@/db";
import { sitePageOptions } from "@/lib/admin/queries";
import { bannerMode } from "@/lib/banner";
import { todayIST } from "@/lib/ca/constants";
import { lastDateToApply } from "@/lib/key-dates";
import { readSavedBanner } from "@/lib/looks";

export const metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const [[settings], options, pages] = await Promise.all([
    getDb()
      .select({ keyDatesMd: s.siteSettings.keyDatesMd, announcement: s.siteSettings.announcement, announcementActive: s.siteSettings.announcementActive })
      .from(s.siteSettings)
      .where(eq(s.siteSettings.id, 1)),
    readSavedBanner(),
    sitePageOptions(),
  ]);
  const text = settings?.announcement ?? "";
  const keyDatesMd = settings?.keyDatesMd ?? "";
  const last = lastDateToApply(keyDatesMd);
  return (
    <>
      <PageHeader title="Announcement and key dates" description="The line at the top of every page, and the dates on the home page and exam guide." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel title="Announcement">
          <AnnouncementForm
            saved={{ show: settings?.announcementActive ? bannerMode(options, text, last) : "off", text, href: options.href, until: options.until }}
            last={last}
            today={todayIST()}
            pages={pages}
          />
        </Panel>
        <Panel title="Key dates">
          <KeyDatesEditor md={keyDatesMd} />
        </Panel>
      </div>
    </>
  );
}
