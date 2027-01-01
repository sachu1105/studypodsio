import type { Area } from "@/lib/guides/space/types";

const STARS = [[58, 14, 1.3], [104, 34, 0.9], [150, 12, 1], [262, 16, 0.9], [300, 42, 1.2], [392, 30, 1], [14, 40, 1]] as const;

/**
 * A small drawing above the title of each tab: a satellite on its orbit, or a missile on its arc. Decoration only, so it
 * is hidden from screen readers, and it stands still for people who ask for less motion.
 * What moves is turned around the centre of a big circle that lies far below the picture.
 */
export function SkyScene({ area }: { area: Area }) {
  return (
    <svg viewBox="0 0 400 76" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mx-auto -mt-4 mb-3 block w-full max-w-88 overflow-visible sm:-mt-8 sm:mb-4 sm:max-w-md">
      {area === "space" ? <Space /> : <Missile />}
    </svg>
  );
}

function Space() {
  return (
    <>
      {STARS.map(([x, y, r], i) => (
        <circle key={x} cx={x} cy={y} r={r} className="fill-primary opacity-60 motion-safe:animate-twinkle" style={{ animationDelay: `${i * -0.9}s` }} />
      ))}
      <path d="M20 57.6A600 600 0 0 1 380 57.6" className="stroke-primary/35" strokeWidth={1.25} strokeDasharray="1 6" />

      {/* Rocket, on its way up */}
      <g transform="translate(58 50) rotate(38)">
        <g className="motion-safe:animate-hover-drift">
          <path d="M-2.6 12.5 0 21l2.6-8.5Z" className="fill-review" />
          <path d="M-5 5-10 12.5l5-1.5ZM5 5l5 7.5L5 11Z" className="fill-primary" />
          <path d="M0-16C4.6-11 6-5.5 6 0c0 4.6-.8 8.8-2 12.5h-8C-5.2 8.8-6 4.6-6 0c0-5.5 1.4-11 6-16Z" className="fill-card stroke-primary" strokeWidth={1.6} />
          <circle cy={-3} r={2.4} className="fill-primary-soft stroke-primary" strokeWidth={1.4} />
        </g>
      </g>

      {/* Moon */}
      <circle cx={346} cy={42} r={17} className="fill-primary-soft stroke-primary/50" strokeWidth={1.25} />
      <circle cx={340} cy={37} r={3.4} className="fill-primary/20" />
      <circle cx={352} cy={47} r={4.4} className="fill-primary/20" />
      <circle cx={351} cy={33} r={2} className="fill-primary/20" />

      {/* Satellite, crossing the sky between the rocket and the Moon. It is already on its way when the page opens. */}
      <g className="[--swing:10deg] [transform-origin:200px_630px] [transform:rotate(2deg)] motion-safe:animate-cross-sky motion-safe:[animation-delay:-8s] motion-safe:[animation-duration:22s]">
        <g transform="translate(200 30)">
          <path d="M-7 0h-3M7 0h3M0 6v4" className="stroke-primary" strokeWidth={1.6} />
          <path d="M-25-4.5h15v9h-15ZM10-4.5h15v9H10Z" className="fill-primary-soft stroke-primary" strokeWidth={1.4} />
          <path d="M-20-4.5v9M-15-4.5v9M15-4.5v9M20-4.5v9" className="stroke-primary/60" strokeWidth={1} />
          <rect x={-7} y={-6.5} width={14} height={13} rx={2.5} className="fill-card stroke-primary" strokeWidth={1.6} />
          <path d="M-4.5 13.5a5.5 5.5 0 0 1 9 0Z" className="fill-primary" />
        </g>
      </g>
    </>
  );
}

function Missile() {
  return (
    <>
      <path d="M30 66h340" className="stroke-primary/25" strokeWidth={1.25} />
      <path d="M47 62A400 400 0 0 1 353 62" transform="translate(0 -3)" className="stroke-primary/40" strokeWidth={1.25} strokeDasharray="5 6" />

      {/* Launcher */}
      <path d="m42 60 17-9" className="stroke-primary" strokeWidth={4.5} />
      <path d="M33 60h24v3H33Z" className="fill-primary stroke-primary" strokeWidth={1.5} />
      <circle cx={38} cy={65} r={2.8} className="fill-card stroke-primary" strokeWidth={1.5} />
      <circle cx={52} cy={65} r={2.8} className="fill-card stroke-primary" strokeWidth={1.5} />

      {/* Target */}
      <ellipse cx={356} cy={65} rx={20} ry={5.5} className="fill-primary-soft stroke-primary/50" strokeWidth={1.25} />
      <ellipse cx={356} cy={65} rx={11} ry={3} className="stroke-primary/70" strokeWidth={1.25} />
      <ellipse cx={356} cy={65} rx={3.5} ry={1.2} className="fill-primary" />

      <g className="[--swing:20deg] [transform-origin:200px_429px] [transform:rotate(4deg)] motion-safe:animate-cross-sky motion-safe:[animation-duration:9s]">
        <g transform="translate(200 29)">
          <path d="m-17-2.5-10 2.5 10 2.5Z" className="fill-review" />
          <path d="m-12-3.5-6-5h5l6 5ZM-12 3.5l-6 5h5l6-5Z" className="fill-primary" />
          <path d="M-17-3.8H7C12-3.8 16-2 19 0 16 2 12 3.8 7 3.8h-24Z" className="fill-card stroke-primary" strokeWidth={1.6} />
          <path d="M6-3.6v7.2" className="stroke-primary" strokeWidth={1.4} />
        </g>
      </g>
    </>
  );
}
