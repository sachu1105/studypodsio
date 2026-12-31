import { z } from "zod";

/*
 * The home page wording an admin can change in Admin → Home page. An empty field shows the built-in text below,
 * so clearing a field brings the original back.
 */
export const HOME_COPY_FIELDS = {
  eyebrow: { label: "Small line above the headline", max: 60, original: "Kerala High Court Assistant (HCA) exam" },
  line1: { label: "Headline, first line", max: 40, original: "Prepare calmly." },
  line2: { label: "Headline, second line (green)", max: 40, original: "Pass confidently." },
  intro: { label: "Sentence under the headline", max: 160, original: "Practise with real questions from past papers." },
  introMore: { label: "Second sentence (computers only)", max: 200, original: "See every answer explained, and keep up with daily Kerala current affairs." },
  malayalam: { label: "Malayalam line (computers only)", max: 160, original: "കേരള ഹൈക്കോടതി അസിസ്റ്റന്റ് പരീക്ഷയ്ക്കായി തയ്യാറെടുക്കാം." },
  pillTag: { label: "Link above the headline: tag", max: 16, original: "2026" },
  pillText: { label: "Link above the headline: text", max: 60, original: "See which topics come up most" },
  whyTitle: { label: "Heading above the feature cards", max: 80, original: "Everything for one exam, nothing else" },
  whyText: { label: "Sentence under that heading (computers only)", max: 200, original: "No clutter from other exams. Just what the Kerala High Court Assistant paper asks for." },
} as const;

export type HomeCopyField = keyof typeof HOME_COPY_FIELDS;
export type HomeCopy = Record<HomeCopyField, string>;
export const homeCopyFields = Object.keys(HOME_COPY_FIELDS) as HomeCopyField[];

export const homeCopySchema = z.object(
  Object.fromEntries(
    homeCopyFields.map((f) => [f, z.string().trim().max(HOME_COPY_FIELDS[f].max, `Keep it under ${HOME_COPY_FIELDS[f].max} characters.`).default("")]),
  ) as Record<HomeCopyField, z.ZodDefault<z.ZodString>>,
);

/** What the admin wrote, field by field; "" where the original shows. */
export function readHomeCopy(value: unknown): HomeCopy {
  const saved = (value ?? {}) as Partial<Record<string, unknown>>;
  return Object.fromEntries(homeCopyFields.map((f) => [f, typeof saved[f] === "string" ? saved[f] : ""])) as HomeCopy;
}
