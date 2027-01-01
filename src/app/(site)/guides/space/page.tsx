import type { Metadata } from "next";
import { SpaceGuidePage } from "@/components/guides/space-guide-page";
import { defaultOgImage, siteConfig } from "@/lib/site";

export const revalidate = 3600;

const title = "India's Space Missions: ISRO Timeline";
const description =
  "ISRO missions in order, from Aryabhata to Chandrayaan-3 and Gaganyaan: year, purpose, rocket and result, with the ones people mix up and a quick drill.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/guides/space" },
  openGraph: { title: `${title} · ${siteConfig.name}`, description, images: [defaultOgImage] },
};

export default function SpacePage() {
  return <SpaceGuidePage area="space" title={title} description={description} />;
}
