import { useId } from "react";
import { Stars } from "@/components/feedback/stars";
import { cn } from "@/lib/utils";
import styles from "./letter.module.css";

const HEART = "M50 69 C41 61 31 54 31 44 C31 37 36 33 41 33 C45 33 48 35 50 39 C52 35 55 33 59 33 C64 33 69 37 69 44 C69 54 59 61 50 69 Z";

/** A red wax seal with a heart pressed into it. Decorative. */
export function WaxSeal({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`${id}wax`} cx="36%" cy="28%" r="80%">
          <stop offset="0" stopColor="#e5484d" />
          <stop offset="0.5" stopColor="#bd2029" />
          <stop offset="1" stopColor="#7d0d18" />
        </radialGradient>
        <linearGradient id={`${id}dish`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8f111c" />
          <stop offset="1" stopColor="#cb2a32" />
        </linearGradient>
        <linearGradient id={`${id}shine`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="0.4" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#4a0610" stopOpacity="0.6" />
        </linearGradient>
      </defs>
      <path d="M95.0 50.0 C95.2 56.7 95.2 64.6 92.3 70.4 C89.5 76.2 83.1 80.7 77.7 84.8 C72.4 88.9 66.6 92.8 60.2 94.8 C53.8 96.8 45.7 98.4 39.3 96.8 C32.9 95.2 26.7 89.8 21.9 85.2 C17.2 80.5 13.9 74.7 10.8 68.9 C7.7 63.0 4.1 56.6 3.5 50.0 C2.9 43.4 4.1 35.2 7.2 29.4 C10.3 23.6 16.8 19.2 22.3 15.2 C27.7 11.2 33.5 6.5 39.8 5.2 C46.0 3.8 53.2 5.8 59.8 7.1 C66.4 8.5 74.1 9.4 79.3 13.3 C84.5 17.1 88.4 24.1 91.0 30.3 C93.6 36.4 94.8 43.3 95.0 50.0 Z" fill={`url(#${id}wax)`} />
      <path d="M95.0 50.0 C95.2 56.7 95.2 64.6 92.3 70.4 C89.5 76.2 83.1 80.7 77.7 84.8 C72.4 88.9 66.6 92.8 60.2 94.8 C53.8 96.8 45.7 98.4 39.3 96.8 C32.9 95.2 26.7 89.8 21.9 85.2 C17.2 80.5 13.9 74.7 10.8 68.9 C7.7 63.0 4.1 56.6 3.5 50.0 C2.9 43.4 4.1 35.2 7.2 29.4 C10.3 23.6 16.8 19.2 22.3 15.2 C27.7 11.2 33.5 6.5 39.8 5.2 C46.0 3.8 53.2 5.8 59.8 7.1 C66.4 8.5 74.1 9.4 79.3 13.3 C84.5 17.1 88.4 24.1 91.0 30.3 C93.6 36.4 94.8 43.3 95.0 50.0 Z" fill="none" stroke={`url(#${id}shine)`} strokeWidth="2.5" transform="translate(2.5 2.5) scale(0.95)" />
      {/* The dish the stamp leaves: dark on the lit side, bright on the far side. */}
      <circle cx="50" cy="50" r="33" fill={`url(#${id}dish)`} />
      <circle cx="50" cy="50" r="33" fill="none" stroke="#6b0a14" strokeOpacity="0.6" strokeWidth="1.5" />
      <path d="M27 74 A33 33 0 0 0 83 50" fill="none" stroke="#ff9a94" strokeOpacity="0.6" strokeWidth="1.5" strokeLinecap="round" />
      {/* The raised heart: shadow, highlight, face. */}
      <path d={HEART} fill="#5f0812" opacity="0.75" transform="translate(1.8 2.2)" />
      <path d={HEART} fill="#ff9d97" transform="translate(-0.9 -1.1)" />
      <path d={HEART} fill={`url(#${id}wax)`} />
      <path d="M36 43 C36 39 39 37 42 37" fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** The sending animation: the letter folds, goes into the envelope, is sealed and flies away. */
export function EnvelopeFlight({ message, name, rating }: { message: string; name: string; rating: number | null }) {
  const id = useId();
  const url = (part: string) => `url(#${id}${part})`;
  return (
    <div className={styles.stage} aria-hidden="true" data-testid="envelope">
      {/* Shared paints for the envelope pieces below. */}
      <svg width="0" height="0" className="absolute">
        <defs>
          <linearGradient id={`${id}left`} x1="0" y1="0" x2="1" y2="0.3">
            <stop offset="0" stopColor="#0c7355" />
            <stop offset="1" stopColor="#0a5f47" />
          </linearGradient>
          <linearGradient id={`${id}right`} x1="1" y1="0" x2="0" y2="0.3">
            <stop offset="0" stopColor="#15916b" />
            <stop offset="1" stopColor="#0a634a" />
          </linearGradient>
          <linearGradient id={`${id}bottom`} x1="0" y1="0" x2="0.25" y2="1">
            <stop offset="0" stopColor="#128561" />
            <stop offset="1" stopColor="#0a5f47" />
          </linearGradient>
          <linearGradient id={`${id}flap`} x1="0" y1="0" x2="0.15" y2="1">
            <stop offset="0" stopColor="#0d7556" />
            <stop offset="1" stopColor="#169a71" />
          </linearGradient>
          <linearGradient id={`${id}inside`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0c6a4f" />
            <stop offset="1" stopColor="#053f2f" />
          </linearGradient>
          <filter id={`${id}soft`} x="-10%" y="-20%" width="120%" height="140%">
            <feDropShadow dx="0" dy="-1" stdDeviation="2" floodColor="#02231a" floodOpacity="0.5" />
          </filter>
          <filter id={`${id}cast`} x="-10%" y="-10%" width="120%" height="130%">
            <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#02231a" floodOpacity="0.55" />
          </filter>
        </defs>
      </svg>

      {/* Sideways and upward travel ease differently, which bends the flight into an arc. */}
      <div className={styles.flyX}>
        <div className={styles.flyY}>
          <div className={styles.press}>
            <div className={styles.back} />

            <div className={styles.flapSlot}>
              <div className={styles.flap}>
                <svg className={styles.face} viewBox="0 0 288 128">
                  <path d="M10 0 H278 Q288 0 288 10 V15 L156 119 Q144 128 132 119 L0 15 V10 Q0 0 10 0 Z" fill={url("flap")} filter={url("cast")} />
                  <path d="M1 16 L132 119 Q144 128 156 119 L287 16" fill="none" stroke="#7fe0b8" strokeOpacity="0.5" />
                </svg>
                <svg className={cn(styles.face, styles.reverse)} viewBox="0 0 288 128">
                  <path d="M0 138 H288 V113 L156 9 Q144 0 132 9 L0 113 Z" fill="#0b6249" />
                  <path d="M26 128 L134 28 Q144 19 154 28 L262 128 Z" fill={url("inside")} />
                </svg>
              </div>
            </div>

            <div className={styles.letter}>
              <div className={cn(styles.paper, styles.top)}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-semibold">Dear StudyPods,</span>
                  {rating && <Stars rating={rating} className="[&_svg]:size-[0.95em]" />}
                </div>
                <p className="mt-[0.5em] line-clamp-3 break-words">{message}</p>
              </div>
              <div className={styles.fold}>
                <div className={cn(styles.paper, styles.lower)}>
                  <p className="mt-auto truncate font-display font-semibold">With love{name && `, ${name}`}</p>
                </div>
                <div className={cn(styles.paper, styles.outside)}>
                  <p className="m-auto font-display text-[1.1em] font-semibold">To StudyPods</p>
                </div>
              </div>
            </div>

            <div className={styles.pocket}>
              <svg viewBox="0 0 288 192">
                <path d="M0 12 Q0 5 6 9 L150 113 V140 L8 191 Q0 190 0 180 Z" fill={url("left")} filter={url("soft")} />
                <path d="M288 12 Q288 5 282 9 L138 113 V140 L280 191 Q288 190 288 180 Z" fill={url("right")} filter={url("soft")} />
                <path d="M3 8 L144 110 L285 8" fill="none" stroke="#7fe0b8" strokeOpacity="0.35" />
                <path d="M4 188 L131 107 Q144 99 157 107 L284 188 Q281 192 276 192 H12 Q7 192 4 188 Z" fill={url("bottom")} filter={url("soft")} />
                <path d="M4 188 L131 107 Q144 99 157 107 L284 188" fill="none" stroke="#7fe0b8" strokeOpacity="0.45" />
              </svg>
              <div className={styles.fibre} />
            </div>

            <div className={styles.seal}>
              <WaxSeal className="size-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
