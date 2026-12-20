import type { ServiceCategory, ServiceCategoryId } from '../types';

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  {
    id: 'painter',
    label: 'مرنج (دهّان)',
    shortLabel: 'مرنج (دهّان)',
    description: 'رنج داخلي وخارجي، معجون، وديكورات حديثة',
    iconName: 'Paintbrush',
  },
  {
    id: 'tiler',
    label: 'مبلط',
    shortLabel: 'مبلط',
    description: 'تركيب بلاط، سيراميك، بورسلين، ورخام بدقة عالية',
    iconName: 'Grid2x2',
  },
  {
    id: 'cleaner',
    label: 'عامل نظافة',
    shortLabel: 'عامل نظافة',
    description: 'تنظيف شقق، فلل، مكاتب، وما بعد التشطيب',
    iconName: 'Sparkles',
  },
  {
    id: 'glass_aluminum',
    label: 'عامل زجاج وألمنيوم',
    shortLabel: 'زجاج وألمنيوم',
    description: 'تفصيل وصيانة شبابيك، أبواب، وواجهات زجاج',
    iconName: 'PanelTop',
  },
  {
    id: 'debris_removal',
    label: 'إخراج مخلفات',
    shortLabel: 'إخراج مخلفات',
    description: 'رفع ونقل مخلفات البناء والترميم من الأدوار',
    iconName: 'Trash2',
  },
  {
    id: 'contractor',
    label: 'مقاول / بناء وترميم',
    shortLabel: 'مقاول وترميم',
    description: 'توسعة، تلبيس، ترميم منازل، وأعمال بناء متكاملة',
    iconName: 'HardHat',
  },
  {
    id: 'plumber',
    label: 'سباك',
    shortLabel: 'سباك',
    description: 'تأسيس سباكة، إصلاح تسربات، وخزانات ومضخات',
    iconName: 'Wrench',
  },
  {
    id: 'electrician',
    label: 'كهربائي',
    shortLabel: 'كهربائي',
    description: 'تمديدات كهربائية، أعطال، لوحات، وإنارة',
    iconName: 'Zap',
  },
  {
    id: 'other',
    label: 'أخرى',
    shortLabel: 'أخرى',
    description: 'أعمال يدوية وصيانة عامة حسب طلبك',
    iconName: 'MoreHorizontal',
  },
];

export function getCategoryLabel(id: ServiceCategoryId): string {
  return SERVICE_CATEGORIES.find((cat) => cat.id === id)?.label ?? 'أخرى';
}
