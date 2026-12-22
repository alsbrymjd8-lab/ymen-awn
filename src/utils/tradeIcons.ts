import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  Briefcase,
  Brush,
  Building2,
  Calculator,
  Camera,
  Car,
  Droplets,
  GraduationCap,
  Grid2x2,
  Hammer,
  HardHat,
  HeartHandshake,
  Home,
  Languages,
  Layers,
  Monitor,
  Paintbrush,
  Palette,
  PanelTop,
  PartyPopper,
  PenTool,
  Pipette,
  Scissors,
  ShieldCheck,
  Shovel,
  Sparkles,
  Sun,
  ThermometerSnowflake,
  Trash2,
  Trees,
  Truck,
  Users,
  Utensils,
  Video,
  WashingMachine,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';

interface TradeVisual {
  icon: LucideIcon;
  shortLabel: string;
}

export interface CategoryIconOption {
  name: string;
  label: string;
  icon: LucideIcon;
}

export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  { name: 'briefcase', label: 'عام / حقيبة', icon: Briefcase },
  { name: 'sparkles', label: 'النظافة', icon: Sparkles },
  { name: 'building-2', label: 'البناء والتشطيبات', icon: Building2 },
  { name: 'wrench', label: 'التأسيسات والصيانة', icon: Wrench },
  { name: 'trees', label: 'الحدائق والخارجية', icon: Trees },
  { name: 'camera', label: 'التصوير والفنون', icon: Camera },
  { name: 'graduation-cap', label: 'التعليم والتدريس', icon: GraduationCap },
  { name: 'party-popper', label: 'المناسبات والحفلات', icon: PartyPopper },
  { name: 'palette', label: 'رسم وإبداع', icon: Palette },
  { name: 'paintbrush', label: 'دهان وديكور', icon: Paintbrush },
  { name: 'hammer', label: 'نجارة وحدادة', icon: Hammer },
  { name: 'zap', label: 'كهرباء وطاقة', icon: Zap },
  { name: 'home', label: 'منازل وشقق', icon: Home },
  { name: 'truck', label: 'نقل وتحميل', icon: Truck },
  { name: 'utensils', label: 'طبخ وضيافة', icon: Utensils },
  { name: 'scissors', label: 'خياطة وتفصيل', icon: Scissors },
  { name: 'car', label: 'سائق وتوصيل', icon: Car },
  { name: 'book-open', label: 'قرآن وكتب', icon: BookOpen },
  { name: 'monitor', label: 'حاسوب ومهارات', icon: Monitor },
  { name: 'heart-handshake', label: 'خدمات خاصة', icon: HeartHandshake },
  { name: 'shield-check', label: 'حماية وعزل', icon: ShieldCheck },
];

const CATEGORY_ICON_MAP = new Map<string, LucideIcon>(
  CATEGORY_ICON_OPTIONS.map((opt) => [opt.name, opt.icon])
);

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
  // التصوير والفنون والإبداع
  { match: 'فوتوغرافي', icon: Camera, shortLabel: 'مصوّر فوتوغرافي' },
  { match: 'فيديو', icon: Video, shortLabel: 'فيديو ومونتاج' },
  { match: 'جداريات', icon: Paintbrush, shortLabel: 'رسّام جداريات' },
  { match: 'رسّام', icon: Palette, shortLabel: 'رسّام' },
  { match: 'خطّاط', icon: PenTool, shortLabel: 'خطّاط ولوحات' },
  // التعليم والتدريس الخصوصي
  { match: 'مواد علمية', icon: Calculator, shortLabel: 'مواد علمية' },
  { match: 'إنجليزية', icon: Languages, shortLabel: 'لغة إنجليزية' },
  { match: 'قرآن', icon: BookOpen, shortLabel: 'قرآن كريم' },
  { match: 'حاسوب', icon: Monitor, shortLabel: 'حاسوب ومهارات' },
  { match: 'خصوصي', icon: GraduationCap, shortLabel: 'تأسيس ومتابعة' },
  // المناسبات والخدمات الخاصة
  { match: 'حفلات', icon: PartyPopper, shortLabel: 'تنسيق حفلات' },
  { match: 'طبّاخ', icon: Utensils, shortLabel: 'طبخ ولائم' },
  { match: 'خيّاط', icon: Scissors, shortLabel: 'خياطة وتفصيل' },
  { match: 'سائق', icon: Car, shortLabel: 'سائق وتوصيل' },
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

export function getCategoryIconByName(
  iconName?: string | null,
  fallbackCategoryName?: string
): LucideIcon {
  if (iconName) {
    const matched = CATEGORY_ICON_MAP.get(iconName.trim().toLowerCase());
    if (matched) return matched;
  }
  if (fallbackCategoryName) {
    return getCategoryIcon(fallbackCategoryName);
  }
  return Briefcase;
}

export function getCategoryIcon(categoryName: string): LucideIcon {
  if (categoryName.includes('النظافة')) return Sparkles;
  if (categoryName.includes('البناء')) return Building2;
  if (categoryName.includes('التأسيسات')) return Wrench;
  if (categoryName.includes('الحدائق')) return Trees;
  if (categoryName.includes('التصوير') || categoryName.includes('الفنون')) return Camera;
  if (categoryName.includes('التعليم') || categoryName.includes('التدريس')) return GraduationCap;
  if (categoryName.includes('المناسبات')) return PartyPopper;
  return Briefcase;
}
