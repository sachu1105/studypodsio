import { notFound, redirect } from "next/navigation";
import { RESERVED_TYPE_SLUGS } from "@/lib/descriptive";
import { examHref } from "@/lib/site";

/** Old writing-type pages: the guide and questions are on the topic's syllabus page now. */
export default async function WritingTypePage({ params }: { params: Promise<{ typeSlug: string }> }) {
  const { typeSlug } = await params;
  if (RESERVED_TYPE_SLUGS.includes(typeSlug) || !/^[a-z0-9-]+$/.test(typeSlug)) notFound();
  redirect(`${examHref()}/${typeSlug}`);
}
