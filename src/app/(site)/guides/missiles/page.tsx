import type { Metadata } from "next";
import { SpaceGuidePage } from "@/components/guides/space-guide-page";
import { defaultOgImage, siteConfig } from "@/lib/site";

export const revalidate = 3600;

const title = "Missiles of India: Types and Ranges Compared";
const description =
  "Agni, Prithvi, Akash, BrahMos, Nag and more: type, range, what each is fired from and how to remember it. Filter by type or range, then test yourself.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/guides/missiles" },
  openGraph: { title: `${title} · ${siteConfig.name}`, description, images: [defaultOgImage] },
};

export default function MissilesPage() {
  return <SpaceGuidePage area="missiles" title={title} description={description} />;
}
