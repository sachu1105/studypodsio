import { z } from "zod";

/*
 * How a paid pack looks. Chosen in Admin → Bundles, display only: price and access never read it.
 * An empty look is the original design.
 */

/** The light corner, the middle, the dark side the text sits on, the glow and the small icon colour. */
export const LOOK_COLORS = {
  lime: { label: "Lime", from: "#8FD621", mid: "#1E7F45", deep: "#0B3D22", dark: "#052616", glow: "#DDF73A", accent: "oklch(0.9 0.15 120)" },
  ocean: { label: "Ocean", from: "#1A6FB5", mid: "#1B57A8", deep: "#123A78", dark: "#081B3D", glow: "#2585CC", accent: "#9BE3FF" },
  violet: { label: "Violet", from: "#8347D6", mid: "#6D3FC4", deep: "#3E2280", dark: "#1C0F42", glow: "#8E50DE", accent: "#E3C6FF" },
  rose: { label: "Rose", from: "#B82C50", mid: "#B02A55", deep: "#6B1638", dark: "#350A1D", glow: "#D64468", accent: "#FFC9D3" },
  gold: { label: "Gold", from: "#97630D", mid: "#74480A", deep: "#573508", dark: "#2B1A05", glow: "#AF7612", accent: "#FFE08A" },
  ink: { label: "Black", from: "#4B5563", mid: "#374151", deep: "#1F2530", dark: "#0C0F14", glow: "#7C8798", accent: "#E5E7EB" },
} as const;
export type LookColor = keyof typeof LOOK_COLORS;

export const LOOK_ICONS = {
  sparkles: "Sparkles",
  crown: "Crown",
  star: "Star",
  trophy: "Trophy",
  gift: "Gift",
  flame: "Flame",
  book: "Book",
  scale: "Scales of justice",
} as const;
export type LookIcon = keyof typeof LOOK_ICONS;

export const LOOK_ANIMATIONS = {
  glow: "Soft glow",
  shine: "Moving shine",
  drift: "Drifting colour",
  none: "None",
} as const;
export type LookAnimation = keyof typeof LOOK_ANIMATIONS;

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

export const bundleLookSchema = z.object({
  /** The small chip, e.g. "Best value". Empty: the original wording. */
  label: z.string().trim().max(30, "Keep it under 30 characters.").default(""),
  /** e.g. "Onam offer", shown beside the discount. */
  offer: z.string().trim().max(40, "Keep it under 40 characters.").default(""),
  headline: z.string().trim().max(60, "Keep it under 60 characters.").default(""),
  icon: z.enum(keys(LOOK_ICONS)).default("sparkles"),
  color: z.enum(keys(LOOK_COLORS)).default("lime"),
  animation: z.enum(keys(LOOK_ANIMATIONS)).default("glow"),
});
export type BundleLook = z.infer<typeof bundleLookSchema>;

export const DEFAULT_LOOK: BundleLook = bundleLookSchema.parse({});

/** Anything unreadable in the database shows the original design instead of breaking the page. */
export const readLook = (value: unknown): BundleLook => bundleLookSchema.safeParse(value ?? {}).data ?? DEFAULT_LOOK;
