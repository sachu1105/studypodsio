import { redirect } from "next/navigation";
import { examHref } from "@/lib/site";

/** The descriptive section lives in the syllabus now: each writing type is a topic with its guide. */
export default function DescriptivePage() {
  redirect(`${examHref()}#descriptive`);
}
