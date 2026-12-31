/*
 * Helps with the usual trouble: knowing the Article but mixing up its number.
 * Everything here is our own wording. No server imports: the search box uses it too.
 */

const range = (from: number, to: number, add: number): [string, string][] =>
  Array.from({ length: to - from + 1 }, (_, i) => [String(from + i), String(from + i + add)]);

/** The same rule for the Union and for the States. Checked against the official titles. */
const UNION_STATE: [string, string][] = [
  ...range(72, 79, 89),
  ["81", "170"],
  ...range(83, 88, 89),
  ...range(89, 92, 93),
  ...range(93, 96, 85),
  ...range(97, 107, 89),
  ...range(109, 111, 89),
  ...range(112, 123, 90),
];

const PANCHAYAT_MUNICIPALITY: [string, string][] = (
  [["D", "T"], ["E", "U"], ["F", "V"], ["G", "W"], ["H", "X"], ["I", "Y"], ["J", "Z"], ["K", "ZA"], ["L", "ZB"], ["M", "ZC"], ["N", "ZF"], ["O", "ZG"]] as const
).map(([p, m]) => [`243${p}`, `243${m}`]);

export type Twin = { id: string; label: string; hint: string };

const twins = new Map<string, Twin>();
for (const [u, s] of UNION_STATE) {
  const add = Number(s) - Number(u);
  twins.set(u, { id: s, label: "Same rule for the States", hint: `${u} + ${add} = ${s}` });
  twins.set(s, { id: u, label: "Same rule for the Union", hint: `${s} − ${add} = ${u}` });
}
for (const [p, m] of PANCHAYAT_MUNICIPALITY) {
  twins.set(p, { id: m, label: "Same rule for municipalities", hint: `${p} for panchayats, ${m} for municipalities` });
  twins.set(m, { id: p, label: "Same rule for panchayats", hint: `${p} for panchayats, ${m} for municipalities` });
}

export const twinOf = (id: string): Twin | undefined => twins.get(id);

export type MixUp = { title: string; items: [id: string, label: string][]; trick: string };

export const MIX_UPS: MixUp[] = [
  { title: "Three emergencies", items: [["352", "National"], ["356", "State"], ["360", "Financial"]], trick: "Start at 352 and add 4 each time: nation, State, money." },
  { title: "Two powers of pardon", items: [["72", "President"], ["161", "Governor"]], trick: "72 + 89 = 161. Many Union Articles sit 89 before their State twin." },
  { title: "Two courts for writs", items: [["32", "Supreme Court"], ["226", "High Court"]], trick: "226 has more digits and more reach: it covers any purpose, not only fundamental rights." },
  { title: "Two kinds of Ordinance", items: [["123", "President"], ["213", "Governor"]], trick: "Same digits. Swap the 1 and the 2 in 123 and you get 213." },
  { title: "Chief law officers", items: [["76", "Attorney-General"], ["165", "Advocate-General"]], trick: "76 + 89 = 165. The CAG is separate, at 148." },
  { title: "Equality, five in a row", items: [["14", "Before law"], ["15", "No discrimination"], ["16", "Public jobs"], ["17", "Untouchability"], ["18", "Titles"]], trick: "Law, Discrimination, Jobs, Untouchability, Titles: it goes from the widest rule to the narrowest." },
  { title: "Property, before and after", items: [["31", "Removed right"], ["300A", "Today’s right"]], trick: "It left Part III in 1978 and came back as 300A, a legal right and no longer a fundamental one." },
  { title: "Education in four places", items: [["21A", "The right, ages 6 to 14"], ["45", "Below six"], ["51A", "Parent’s duty"], ["30", "Minority institutions"]], trick: "Right (21A), State’s goal (45), your duty (51A)." },
  { title: "Three national commissions", items: [["338", "Scheduled Castes"], ["338A", "Scheduled Tribes"], ["338B", "Backward Classes"]], trick: "They run in the order they were set up as separate bodies: SC, ST (2004), BC (2018)." },
  { title: "Money in Parliament", items: [["110", "Money Bill"], ["112", "Budget"], ["280", "Finance Commission"], ["279A", "GST Council"]], trick: "First what a Money Bill is (110), then the Budget itself (112)." },
  { title: "Who appoints court staff", items: [["146", "Supreme Court"], ["229", "High Court"]], trick: "229 is the Article behind High Court Assistant posts. Remember it as your own." },
  { title: "Service Articles", items: [["309", "Recruitment rules"], ["310", "Pleasure"], ["311", "Protection"], ["312", "All-India services"], ["315", "PSC"]], trick: "Hired (309), can be let go (310), but not without a hearing (311)." },
  { title: "Voting and elections", items: [["324", "Election Commission"], ["326", "Vote at 18"], ["329", "Court bar"]], trick: "324 runs it, 326 votes in it, 329 keeps courts out of it." },
  { title: "Delhi and Puducherry", items: [["239A", "Puducherry"], ["239AA", "Delhi"]], trick: "Delhi is the capital, so it gets the extra capital A." },
];

/** Tips for single Articles, shown on their page and in search. Mix-up tricks are added to these. */
const TIPS: Record<string, string> = {
  "1": "Article 1 names the country: India, that is Bharat.",
  "17": "17 ends untouchability, in the middle of the equality group (14 to 18).",
  "21": "21 is the age people link with adult life: life and liberty.",
  "24": "24 bans child labour below 14. Both numbers end in 4.",
  "44": "44: one code for all, the same digit twice.",
  "50": "50 splits things in half: judiciary on one side, executive on the other.",
  "51A": "51A came with the 42nd Amendment. Ten duties then, eleven now.",
  "61": "61 for impeachment comes right after 60, the oath. Break the oath and face the next Article.",
  "108": "108 is a joint sitting: both Houses of 1 Parliament, 0 deadlock.",
  "141": "141 binds all courts, 142 does complete justice, 143 gives advice.",
  "142": "141 binds all courts, 142 does complete justice, 143 gives advice.",
  "143": "141 binds all courts, 142 does complete justice, 143 gives advice.",
  "169": "168 lists the Houses, 169 lets Parliament remove one.",
  "249": "249 needs the Rajya Sabha. So does 312 for new All-India services.",
  "312": "312 needs the Rajya Sabha. So does 249 for State List laws.",
  "368": "368 is how the Constitution changes, just before the temporary provisions begin at 369.",
};

export const mixUpsFor = (id: string) => MIX_UPS.filter((m) => m.items.some(([i]) => i === id));
export const tipFor = (id: string) => TIPS[id] ?? mixUpsFor(id)[0]?.trick;
