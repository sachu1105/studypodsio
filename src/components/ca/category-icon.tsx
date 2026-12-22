import {
  Award,
  CalendarDays,
  ClipboardList,
  FlaskConical,
  Globe,
  Landmark,
  Leaf,
  Shield,
  TreePalm,
  TrendingUp,
  Trophy,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import type { CaCategoryKey } from "@/lib/ca/constants";

export const CA_CATEGORY_ICONS: Record<CaCategoryKey, LucideIcon> = {
  national: Landmark,
  kerala: TreePalm,
  international: Globe,
  economy: TrendingUp,
  science_tech: FlaskConical,
  awards: Award,
  sports: Trophy,
  appointments: UserCheck,
  schemes: ClipboardList,
  defence: Shield,
  environment: Leaf,
  days_events: CalendarDays,
};
