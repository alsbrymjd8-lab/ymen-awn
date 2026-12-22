import type { LucideIcon } from 'lucide-react';
import {
  Brush,
  Building2,
  Droplets,
  Hammer,
  HardHat,
  Home,
  Layers,
  Paintbrush,
  PanelTop,
  Pipette,
  ShieldCheck,
  Shovel,
  Sparkles,
  Sun,
  ThermometerSnowflake,
  Trash2,
  Truck,
  Users,
  WashingMachine,
  Wind,
  Wrench,
  Zap,
  Trees,
  Grid2x2,
} from 'lucide-react';

interface TradeVisual {
  icon: LucideIcon;
  shortLabel: string;
}

const KEYWORD_MAP: Array<{ match: string; icon: LucideIcon; shortLabel: string }> = [
  { match: 'خزانات مياه', icon: Droplets, shortLabel: 'تنظيف خزانات' },
  { match: 'أحواش', icon: Sparkles, shortLabel: 'تنظيف أحواش' },
  { match: 'نوافذ', icon: PanelTop, shortLabel: 'تنظيف نوافذ' },
  { match: 'شقق', icon: Home, shortLabel: 'تنظيف شقق' },
  { match: 'مخلفات', icon: Trash2, shortLabel: 'مخلفات عمائر' },
  { match: 'عامل حر', icon: Users, shortLabel: 'عامل حر' },
  { match: 'معلم بناء', icon: Building2, shortLabel: 'معلم بناء' },
  { match: 'مليّس', icon: Layers, shortLabel: 'مليّس' },
  { match: 'مبلّط', icon: Grid2x2, shortLabel: 'مبلّط' },
  { match: 'مرنّج', icon: Paintbrush, shortLabel: 'مرنّج' },
  { match: 'جبس', icon: Brush, shortLabel: 'جبس وبلاستر' },
  { match: 'عزل', icon: ShieldCheck, shortLabel: 'عزل أسطح' },
  { match: 'قرميد', icon: Home, shortLabel: 'قرميد' },
  { match: 'لحّام', icon: Hammer, shortLabel: 'لحّام وحدّاد' },
  { match: 'ألمنيوم', icon: PanelTop, shortLabel: 'ألمنيوم وزجاج' },
  { match: 'سباك', icon: Pipette, shortLabel: 'سباك' },
  { match: 'كهربائي', icon: Zap, shortLabel: 'كهربائي' },
  { match: 'طاقة شمسية', icon: Sun, shortLabel: 'طاقة شمسية' },
  { match: 'تكييف', icon: ThermometerSnowflake, shortLabel: 'تكييف وتبريد' },
  { match: 'غسالات', icon: WashingMachine, shortLabel: 'غسالات وثلاجات' },
  { match: 'نجّار', icon: Hammer, shortLabel: 'نجّار' },
  { match: 'صيانة عامة', icon: Wrench, shortLabel: 'صيانة عامة' },
  { match: 'حدائق', icon: Trees, shortLabel: 'حدائق وتشجير' },
  { match: 'حفّار', icon: Shovel, shortLabel: 'حفّار' },
  { match: 'مجاري', icon: Wind, shortLabel: 'مجاري وتسليك' },
  { match: 'حمّال عفش', icon: Truck, shortLabel: 'نقل عفش' },
];

export function getTradeVisual(tradeName: string): TradeVisual {
  const found = KEYWORD_MAP.find((entry) => tradeName.includes(entry.match));
  if (found) {
    return { icon: found.icon, shortLabel: found.shortLabel };
  }
  return { icon: HardHat, shortLabel: tradeName };
}

/**
 * Preferred order for the 3×3 most-requested services grid on the Home page.
 */
export const HOME_TOP_9_KEYWORDS = [
  'خزانات مياه',
  'أحواش',
  'نوافذ',
  'شقق',
  'مخلفات',
  'عامل حر',
  'مرنّج',
  'مبلّط',
  'سباك',
];

export function getCategoryIcon(categoryName: string): LucideIcon {
  if (categoryName.includes('النظافة')) return Sparkles;
  if (categoryName.includes('البناء')) return Building2;
  if (categoryName.includes('التأسيسات')) return Wrench;
  if (categoryName.includes('الحدائق')) return Trees;
  return HardHat;
}
