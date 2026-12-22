import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { examHref } from "@/lib/site";

/** Old guide pages: guides open inline on the topic's syllabus page now. */
export default async function GuidePage({ params }: { params: Promise<{ typeSlug: string; guideId: string }> }) {
  const { typeSlug, guideId } = await params;
  if (!/^[a-z0-9-]+$/.test(typeSlug) || !z.uuid().safeParse(guideId).success) notFound();
  redirect(`${examHref()}/${typeSlug}#guide-${guideId}`);
}
