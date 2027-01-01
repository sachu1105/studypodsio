import { Lightbulb } from "lucide-react";
import { Timeline } from "@/components/guides/entry-list";
import { MissileTable } from "@/components/guides/missile-table";
import { MissionDrill } from "@/components/guides/mission-drill";
import { SkyScene } from "@/components/guides/sky-scene";
import { SpaceFinder } from "@/components/guides/space-finder";
import { JsonLd } from "@/components/seo/json-ld";
import { formatDay } from "@/components/constitution/change-list";
import { publicEnv } from "@/lib/env";
import { getSpaceGuide } from "@/lib/guides/space";
import { MIX_UPS } from "@/lib/guides/space/content";
import { areaHref, type Area } from "@/lib/guides/space/types";
import { getPyqPapers } from "@/lib/pyq";

const h2 = "text-2xl font-semibold tracking-[-0.02em] sm:text-3xl";
const section = "mx-auto mt-14 max-w-5xl scroll-mt-24 sm:mt-20";

/** Both tabs of the Space & Missiles guide. The short list of facts comes first; the full list is below it. */
export async function SpaceGuidePage({ area, title, description }: { area: Area; title: string; description: string }) {
  const [guide, allPapers] = await Promise.all([getSpaceGuide(), getPyqPapers()]);
  const papers = allPapers.filter((p) => p.type === "objective").map((p) => p.year);
  const mine = guide.entries.filter((e) => e.area === area);
  const milestones = mine.filter((e) => e.kind === "milestone");
  const missiles = mine.filter((e) => e.kind !== "milestone");
  const facts = guide.facts[area];
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

  return (
    <div className="container-page py-8 sm:py-14">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: title,
            description,
            url: `${site}${areaHref(area)}`,
            inLanguage: "en-IN",
            isAccessibleForFree: true,
            dateModified: guide.updated,
          },
        ]}
      />
      <div className="mx-auto max-w-3xl text-center">
        <SkyScene area={area} />
        <h1 className="text-3xl leading-tight font-semibold tracking-[-0.03em] text-balance sm:text-5xl">
          {area === "space" ? "India's space missions, in order" : "India's missiles, side by side"}
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-pretty text-muted-foreground sm:text-lg">
          {area === "space" ? "What flew, when, on which rocket, and what came of it." : "What each one is fired from, what it hits, and how far it reaches."}
        </p>
      </div>

      <SpaceFinder area={area} entries={guide.entries} papers={papers}>
        <section aria-labelledby="facts" className="mx-auto mt-10 max-w-5xl scroll-mt-24 sm:mt-14">
          <h2 id="facts" className={h2}>
            {facts.length} facts to know first
          </h2>
          <ul className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-x-12 md:grid-cols-2">
            {facts.map((f) => (
              <li key={f.head + f.text} className="flex gap-4 border-b py-3.5">
                {f.head && <span className="w-24 shrink-0 font-semibold text-primary tabular-nums">{f.head}</span>}
                <span className="min-w-0 text-pretty">{f.text}</span>
              </li>
            ))}
          </ul>
        </section>

        {area === "space" ? (
          <section aria-labelledby="timeline" className={section}>
            <h2 id="timeline" className={h2}>Mission by mission</h2>
            <p className="mt-2 mb-6 max-w-2xl text-muted-foreground">Tap a year to open it.</p>
            <Timeline entries={mine} papers={papers} eras />
          </section>
        ) : (
          <>
            <section aria-labelledby="compare" className={section}>
              <h2 id="compare" className={h2}>Compare the missiles</h2>
              <p className="mt-2 mb-6 max-w-2xl text-muted-foreground">
                Choose a type or a range. Tap a missile to see what it does.
              </p>
              <MissileTable missiles={missiles} papers={papers} />
            </section>
            {milestones.length > 0 && (
              <section aria-labelledby="milestones" className={section}>
                <h2 id="milestones" className={h2}>Programmes and tests to remember</h2>
                <div className="mt-6">
                  <Timeline entries={milestones} papers={papers} />
                </div>
              </section>
            )}
          </>
        )}

        <section aria-labelledby="mix-ups" className={section}>
          <h2 id="mix-ups" className={h2}>Easy to mix up</h2>
          <ul className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
            {MIX_UPS[area].map((m) => (
              <li key={m.title} className="flex flex-col rounded-2xl border bg-card p-5">
                <h3 className="font-semibold">{m.title}</h3>
                <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2.5">
                  {m.items.map(([name, what]) => (
                    <div key={name} className="contents">
                      <dt className="max-w-36 font-medium text-primary">{name}</dt>
                      <dd className="text-muted-foreground">{what}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-auto flex gap-2.5 pt-5 text-[0.9375rem] text-pretty">
                  <Lightbulb className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>{m.trick}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="drill" className={section}>
          <h2 id="drill" className={h2}>Test yourself</h2>
          <div className="mt-5">
            <MissionDrill area={area} entries={mine} />
          </div>
        </section>
      </SpaceFinder>

      <p className="mx-auto mt-10 max-w-5xl text-sm text-muted-foreground">
        Last updated on <time dateTime={guide.updated}>{formatDay(guide.updated)}</time>. Every card names its source, mostly ISRO, DRDO and PIB. Missile ranges are the
        published figures; some are rounded, and websites often disagree.
      </p>
    </div>
  );
}
