"use client";

import { InstallButton } from "@/components/install/install-button";
import { useInstall } from "@/components/install/use-install";
import { siteConfig } from "@/lib/site";

/** Account page: install at any time, even after closing the banner. Hidden inside the installed app. */
export function InstallCard() {
  const { ready, installed, canPrompt, platform, promptInstall } = useInstall();
  // Desktop browsers without an install dialog have nothing useful to offer.
  if (!ready || installed || (platform === "desktop" && !canPrompt)) return null;

  return (
    <section
      aria-labelledby="install-heading"
      className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-subtle p-5 sm:p-6"
    >
      <div>
        <h2 id="install-heading" className="text-lg font-medium">
          Install the {siteConfig.name} app
        </h2>
        <p className="text-muted-foreground">
          Open it from your {platform === "desktop" ? "desktop" : "home screen"}, like any other app.
        </p>
      </div>
      <InstallButton platform={platform} promptInstall={promptInstall}>
        Install app
      </InstallButton>
    </section>
  );
}
