"use client";

import { useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogDescription, SheetContent } from "@/components/ui/dialog";
import type { InstallState } from "@/components/install/use-install";
import { siteConfig } from "@/lib/site";

const STEPS: Record<"ios" | "other", { steps: string[]; note: string }> = {
  ios: {
    steps: [
      "Tap the Share button (the square with an arrow pointing up). In Safari it may be inside the ••• menu.",
      "Scroll down and tap “Add to Home Screen”.",
      "Tap “Add”.",
    ],
    note: "Can't find it? Open this site in Safari and try again.",
  },
  other: {
    steps: [
      "Open the browser menu (usually ⋮ at the top right).",
      "Tap “Install app” or “Add to Home screen”.",
      "Tap “Install” or “Add”.",
    ],
    note: "Can't find it? Open this site in Chrome and try again. If the app is already on your phone, open it from your home screen.",
  },
};

/** Opens the browser's own install dialog, or shows the steps where there isn't one (iPhone, Firefox). */
export function InstallButton({
  platform,
  promptInstall,
  children = "Install",
  ...props
}: Omit<ButtonProps, "onClick"> & {
  platform: InstallState["platform"];
  promptInstall: () => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const { steps, note } = STEPS[platform === "ios" ? "ios" : "other"];

  return (
    <>
      <Button
        {...props}
        onClick={async () => {
          if (!(await promptInstall())) setOpen(true);
        }}
      >
        {children}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <SheetContent title={`Install ${siteConfig.name}`}>
          <DialogDescription>Add it to your home screen in three steps.</DialogDescription>
          <ol className="mt-4 list-decimal space-y-3 pl-5">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-muted-foreground">{note}</p>
        </SheetContent>
      </Dialog>
    </>
  );
}
