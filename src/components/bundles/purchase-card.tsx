"use client";

import {
  BookOpenCheck,
  Infinity as InfinityIcon,
  Newspaper,
  ShieldCheck,
  Timer,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { BundleLook } from "@/lib/bundle-look";
import { LookIcon } from "./look-icon";
import { LOOK_ACCENT, LOOK_BG, lookStyle, MESH_CHIP, PremiumMesh } from "./premium-backdrop";

const inr = (n: number) =>
  `₹${n.toLocaleString("en-IN", { maximumFractionDigits: n < 100 ? 2 : 0 })}`;

type Props = {
  priceInr: number;
  compareAtInr: number | null;
  /** One line saying what is inside. */
  contents: string;
  hasPapers: boolean;
  hasNews: boolean;
  /** Buy / sign-in / owned / unavailable: rendered by the page, sits under the price. */
  cta: React.ReactNode;
  /** Small line under the button (payment note). */
  footnote?: React.ReactNode;
  look: BundleLook;
  className?: string;
};

/**
 * The bundle's purchase card: a dark gradient hero with glass chips, the one price you pay, and the call
 * to action. No "price per paper" switch: papers aren't sold one by one, so it isn't a real choice.
 */
export function PurchaseCard({
  priceInr,
  compareAtInr,
  contents,
  hasPapers,
  hasNews,
  cta,
  footnote,
  look,
  className,
}: Props) {
  const save =
    compareAtInr && compareAtInr > priceInr
      ? Math.round(((compareAtInr - priceInr) / compareAtInr) * 100)
      : 0;

  return (
    <div className={cn("overflow-hidden rounded-[1.75rem] border bg-card shadow-xl shadow-black/5", className)}>
      {/* Hero */}
      <div className={cn("relative isolate overflow-hidden px-6 pt-7 pb-14 text-center text-white", LOOK_BG)} style={lookStyle(look.color)}>
        <PremiumMesh color={look.color} animation={look.animation} />

        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium",
            MESH_CHIP,
          )}
        >
          <LookIcon name={look.icon} className="size-3.5" /> {look.label || "Full access pack"}
        </span>
        <p className="mt-4 text-[1.75rem] leading-[1.1] font-semibold tracking-tight text-balance">
          {look.headline || (
            <>
              Practise smarter.
              <br />
              Score higher.
            </>
          )}
        </p>
        {contents && <p className="mx-auto mt-3 max-w-[17rem] text-sm text-white/90">{contents}</p>}

        <ul className="mt-5 flex flex-col items-center gap-2 text-sm">
          {[
            ...(hasPapers || !hasNews
              ? [
                  { icon: Timer, text: "Timed, like the real exam" },
                  { icon: BookOpenCheck, text: "Answers with explanations" },
                  { icon: InfinityIcon, text: "Unlimited attempts" },
                ]
              : []),
            ...(hasNews ? [{ icon: Newspaper, text: "News written for the exam" }] : []),
          ].map(({ icon: Icon, text }) => (
            <li
              key={text}
              className={cn("inline-flex items-center gap-2 rounded-full px-3.5 py-1.5", MESH_CHIP)}
            >
              <Icon className={cn("size-4", LOOK_ACCENT)} aria-hidden="true" /> {text}
            </li>
          ))}
        </ul>

        {/* The flowing edge into the white price area */}
        <Waves />
      </div>

      {/* Price + action */}
      {/* relative + -mt-px paints over the hero's last pixel row, so no seam shows at the curve */}
      <div className="relative -mt-px bg-card px-6 pt-1 pb-6 text-center">
        <div>
          {look.offer && <p className="mb-1.5 text-sm font-semibold text-primary">{look.offer}</p>}
          {compareAtInr && save > 0 && (
            <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <span>
                <span className="sr-only">Was </span>
                <s>{inr(compareAtInr)}</s>
              </span>
              <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success-soft-foreground">
                Save {save}%
              </span>
            </p>
          )}
          <p className="flex items-baseline justify-center gap-1.5">
            <span className="text-[2.75rem] leading-none font-semibold tracking-tight tabular-nums">
              {inr(priceInr)}
            </span>
            <span className="text-muted-foreground">one-time</span>
          </p>
          <p className="mt-1.5 text-sm text-muted-foreground">No subscription. Yours to keep.</p>
        </div>

        <div className="mt-5">{cta}</div>

        {footnote && (
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
            {footnote}
          </p>
        )}
      </div>
    </div>
  );
}

/** Two periods of a gentle sine; the strip is twice the card's width, so sliding it by half loops seamlessly. */
function wavePath(amp: number) {
  return `M0 50 Q150 ${50 - amp} 300 50 T600 50 T900 50 T1200 50 V100 H0 Z`;
}

const WAVES = [
  // back to front: see-through layers drift at different speeds and directions; the solid front one meets the price area
  { amp: 26, className: "bottom-3 opacity-20 animate-[marquee_16s_linear_infinite_reverse]" },
  { amp: 20, className: "bottom-1.5 opacity-35 animate-[marquee_11s_linear_infinite]" },
  { amp: 14, className: "-bottom-px animate-[marquee_22s_linear_infinite]" },
];

/** The hero's bottom edge: layered waves in the card colour, flowing slowly sideways. Still for reduced motion. */
function Waves() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-14">
      {WAVES.map(({ amp, className }) => (
        <svg
          key={amp}
          viewBox="0 0 1200 100"
          preserveAspectRatio="none"
          className={cn(
            "absolute left-0 h-full w-[200%] fill-card motion-reduce:animate-none",
            className,
          )}
        >
          <path d={wavePath(amp)} />
        </svg>
      ))}
    </div>
  );
}
