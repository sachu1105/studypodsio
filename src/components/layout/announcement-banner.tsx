import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { currentBanner } from "@/lib/banner";
import { todayIST } from "@/lib/ca/constants";
import { getSiteSettings } from "@/lib/content";
import { getBannerOptions } from "@/lib/looks";

/** One still line above the header, set in Admin → Settings. */
export async function AnnouncementBanner() {
  const [settings, options] = await Promise.all([getSiteSettings(), getBannerOptions()]);
  const banner = currentBanner(settings, options);
  return banner && <AnnouncementBar banner={banner} serverToday={todayIST()} />;
}
