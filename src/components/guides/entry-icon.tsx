import { Earth, Moon, Orbit, Rocket, Satellite, SatelliteDish, Sun, Target, UserRound, type LucideIcon } from "lucide-react";
import type { Entry } from "@/lib/guides/space/types";

/**
 * Where it went or what it is, in one picture. Read from the card's search words, first match wins, so a card added in
 * the admin gets one too.
 */
const ICONS: [RegExp, LucideIcon][] = [
  [/\b(moon|lunar)\b/, Moon],
  [/\b(mars|planet|venus)\b/, Orbit],
  [/\b(sun|solar)\b/, Sun],
  [/\b(astronaut|crew|human spaceflight)\b/, UserRound],
  [/\b(gps|navigation)\b/, SatelliteDish],
  [/\b(earth observation|radar)\b/, Earth],
  [/\b(rocket|launch vehicle)\b/, Rocket],
];

export function EntryIcon({ entry: e, className }: { entry: Entry; className?: string }) {
  const words = e.keys.toLowerCase();
  // A satellite's card may mention its rocket, so "satellite" in the first words decides first.
  const Icon = e.area === "missiles" ? Target : /^[^,]*\bsatellite$/.test(words.split(",")[0]) ? Satellite : (ICONS.find(([test]) => test.test(words))?.[1] ?? Satellite);
  return <Icon aria-hidden="true" strokeWidth={1.75} className={className} />;
}
