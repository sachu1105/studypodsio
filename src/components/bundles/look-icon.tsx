import { BookOpen, Crown, Flame, Gift, Scale, Sparkles, Star, Trophy } from "lucide-react";
import type { LookIcon as Name } from "@/lib/bundle-look";

const ICONS = { sparkles: Sparkles, crown: Crown, star: Star, trophy: Trophy, gift: Gift, flame: Flame, book: BookOpen, scale: Scale };

export function LookIcon({ name, className }: { name: Name; className?: string }) {
  const Icon = ICONS[name];
  return <Icon className={className} aria-hidden="true" />;
}
