import { Landmark, Rocket } from "lucide-react";
import type { Guide } from "@/lib/guides";

const ICONS = { constitution: Landmark, space: Rocket };

export function GuideIcon({ icon, className }: { icon: Guide["icon"]; className?: string }) {
  const Icon = ICONS[icon];
  return <Icon className={className} aria-hidden="true" />;
}
