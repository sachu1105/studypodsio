import { z } from "zod";

/** Links under a syllabus topic, e.g. Indian Constitution & Polity → the Constitution pages. Set in Admin → Syllabus → the topic. */
export type TopicLink = { label: string; href: string };

export const MAX_TOPIC_LINKS = 4;

/** A pasted address of this site becomes a path, so it also works on a preview or a new domain. */
const ownSite = /^https?:\/\/(www\.)?studypods\.in(?=\/|$)/i;

/** A page of this site, or a full https:// address. */
export const hrefSchema = z
  .string()
  .trim()
  .max(500, "That address is too long.")
  .transform((v) => v.replace(ownSite, "") || (v ? "/" : ""))
  // One slash: "//other.site" and "/\other.site" would leave the site.
  .refine((v) => /^\/(?![/\\])[^\s\\]*$/.test(v) || (/^https:\/\//.test(v) && URL.canParse(v)), "Use a page like /constitution, or a full https:// address.");

export const topicLinksSchema = z
  .array(
    z.object({
      label: z.string().trim().min(2, "Write what the link says.").max(60, "Keep it under 60 characters."),
      href: hrefSchema,
    }),
  )
  .max(MAX_TOPIC_LINKS);

/** Anything unreadable in the database shows no links instead of breaking the page. */
export const readTopicLinks = (value: unknown): TopicLink[] => topicLinksSchema.safeParse(value ?? []).data ?? [];
