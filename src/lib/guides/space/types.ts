import { z } from "zod";

/** What a missile is fired at and from. "milestone": a programme or test, not a missile with a range. */
export const KINDS = {
  mission: "Space mission",
  ballistic: "Surface to surface",
  cruise: "Cruise",
  sam: "Surface to air",
  aam: "Air to air",
  tank: "Anti-tank",
  submarine: "From a submarine",
  milestone: "Programme or test",
} as const;
export type Kind = keyof typeof KINDS;
export const kinds = Object.keys(KINDS) as Kind[];

export const AREAS = { space: "Space", missiles: "Missiles" } as const;
export type Area = keyof typeof AREAS;
export const areaHref = (area: Area) => `/guides/${area}`;

const line = (max: number) => z.string().trim().min(1, "Fill this in.").max(max, `Keep it under ${max} characters.`);
const optional = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`).default("");

/** Everything on one card. Saved in guide_entries when an admin changes or adds one. */
export const entrySchema = z
  .object({
    area: z.enum(["space", "missiles"]),
    kind: z.enum(kinds as [Kind, ...Kind[]]),
    name: line(60),
    /** Where it sits on the timeline. Missiles may leave it out. */
    year: z.number({ message: "Enter a year." }).int().min(1940, "Enter a year.").max(2100, "Enter a year.").nullable(),
    /** As shown: "19 April 1975". */
    date: line(80),
    /** Hasn't happened yet. */
    planned: z.boolean().default(false),
    purpose: line(300),
    /** Launch vehicle, or what a missile is fired from. */
    vehicle: line(160),
    result: line(400),
    remember: line(200),
    /** As shown: "150 to 500 km". */
    range: optional(80),
    /** The longest range, for the filter and the bar. */
    km: z.number({ message: "Enter a number." }).positive("Enter a number above 0.").max(20_000).nullable().default(null),
    /** Everyday words people search for, comma separated. */
    keys: optional(300),
    /** Drill question. Must not give the name away. Empty: left out of the drill. */
    clue: optional(240),
    /** Years of past papers that asked about it. */
    asked: z.array(z.number().int().min(1990).max(2100)).max(20).default([]),
    sourceName: line(40),
    sourceUrl: z.url({ protocol: /^https?$/, message: "Use a full https:// address." }).max(500),
  })
  .refine((e) => (e.area === "space") === (e.kind === "mission"), { path: ["kind"], message: "Space entries are space missions; missile entries are not." })
  .refine((e) => e.year !== null || (e.kind !== "mission" && e.kind !== "milestone"), { path: ["year"], message: "The timeline needs a year." });

export type EntryContent = z.infer<typeof entrySchema>;
export type Entry = EntryContent & { id: string };

/** "1975: Aryabhata, India's first satellite." One per line in the admin. */
export type Fact = { head: string; text: string };
export const factsSchema = z.object({ lines: z.array(z.string().trim().min(1).max(300)).min(1, "Write at least one fact.").max(15, "Keep it to 15 or fewer.") });
export function toFact(row: string): Fact {
  const at = row.indexOf(": ");
  return at > 0 && at <= 24 ? { head: row.slice(0, at), text: row.slice(at + 2) } : { head: "", text: row };
}
