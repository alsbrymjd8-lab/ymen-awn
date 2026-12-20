import type { PlatformSettings, ServiceOrder, Worker } from '../types';

const SAMPLE_WORK_SVG_1 =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="280" viewBox="0 0 400 280"><rect width="400" height="280" fill="#E2E8F0"/><rect x="24" y="24" width="352" height="232" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="3"/><path d="M50 200 L140 120 L210 175 L275 110 L350 200 Z" fill="#F59E0B" opacity="0.25"/><circle cx="115" cy="95" r="24" fill="#0F172A" opacity="0.18"/><text x="200" y="232" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#334155">نموذج عمل سابق - يمن عون</text></svg>`
  );

const SAMPLE_WORK_SVG_2 =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="280" viewBox="0 0 400 280"><rect width="400" height="280" fill="#0F172A"/><rect x="24" y="24" width="352" height="232" rx="14" fill="#1E293B" stroke="#F59E0B" stroke-width="2"/><rect x="65" y="65" width="120" height="110" rx="8" fill="#334155"/><rect x="205" y="65" width="130" height="50" rx="8" fill="#F59E0B" opacity="0.8"/><rect x="205" y="125" width="130" height="50" rx="8" fill="#475569"/><text x="200" y="226" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#F8FAFC">صورة معاينة توضيحية</text></svg>`
  );

export const DEFAULT_SETTINGS: PlatformSettings = {
  adminWhatsapp: '770123456',
  apkDownloadUrl:
    'https://github.com/alsbrymjd8-lab/ymen-awn/releases/latest/download/yemen-awn.apk',
  adminPassword: 'admin123',
};

const now = Date.now();
const hoursAgo = (hours: number) => new Date(now - hours * 3600 * 1000).toISOString();

export const SEED_WORKERS: Worker[] = [
  {
    id: 'WRK-101',
    fullName: 'عبدالله يحيى المعمري',
    profession: 'painter',
    extraSkills: 'رنج جوتن، معجون إيطالي، ترخيم وديكورات جبس',
    experienceYears: 9,
    location: 'صنعاء - حدة / شارع الخمسين',
    whatsapp: '777112233',
    idCardImage: SAMPLE_WORK_SVG_2,
    portfolioImages: [SAMPLE_WORK_SVG_1],
    status: 'verified',
    internalNotes: 'معلم دقيق في المواعيد وتعامله ممتاز مع العائلات',
    internalRating: 5,
    createdAt: hoursAgo(120),
  },
  {
    id: 'WRK-102',
    fullName: 'صالح أحمد الحميري',
    profession: 'tiler',
    extraSkills: 'بورسلين، سيراميك حمامات ومطابخ، رخام درج',
    experienceYears: 11,
    location: 'صنعاء - السبعين / بيت بوس',
    whatsapp: '773445566',
    idCardImage: SAMPLE_WORK_SVG_2,
    portfolioImages: [SAMPLE_WORK_SVG_1, SAMPLE_WORK_SVG_2],
    status: 'verified',
    internalNotes: 'سريع في الإنجاز ولديه طاقم مساعد عند الحاجة',
    internalRating: 5,
    createdAt: hoursAgo(96),
  },
  {
    id: 'WRK-103',
    fullName: 'مازن علي السقاف',
    profession: 'plumber',
    extraSkills: 'تأسيس حمامات، تركيب مضخات، كشف تسربات الخزانات',
    experienceYears: 7,
    location: 'عدن - المنصورة / عبدالعزيز',
    whatsapp: '736778899',
    portfolioImages: [SAMPLE_WORK_SVG_1],
    status: 'verified',
    internalNotes: 'متاح للطوارئ اليومية في المنصورة والشيخ عثمان',
    internalRating: 4,
    createdAt: hoursAgo(72),
  },
  {
    id: 'WRK-104',
    fullName: 'طارق محمد الذماري',
    profession: 'debris_removal',
    extraSkills: 'إخراج مخلفات بناء، تنزيل أثاث، توفير دينا نقل',
    experienceYears: 5,
    location: 'صنعاء - التحرير / الصافية',
    whatsapp: '712334455',
    portfolioImages: [],
    status: 'verified',
    internalNotes: 'يلتزم بالسعر المتفق عليه مسبقاً',
    internalRating: 4,
    createdAt: hoursAgo(48),
  },
  {
    id: 'WRK-105',
    fullName: 'فواز نبيل التعزي',
    profession: 'glass_aluminum',
    extraSkills: 'شبابيك دبل جلاس، أبواب ألمنيوم، مطابخ ألمنيوم',
    experienceYears: 6,
    location: 'تعز - الحوبان / شارع جمال',
    whatsapp: '780998877',
    idCardImage: SAMPLE_WORK_SVG_2,
    portfolioImages: [SAMPLE_WORK_SVG_1],
    status: 'pending',
    internalNotes: 'بانتظار مراجعة البطاقة والاتصال للتأكيد',
    internalRating: 0,
    createdAt: hoursAgo(12),
  },
];

export const SEED_ORDERS: ServiceOrder[] = [
  {
    id: 'AWN-1003',
    profession: 'painter',
    location: 'صنعاء - حدة / جولة المصباحي',
    description: 'دهان غرفتين وصالة لون أبيض لؤلؤي مع معالجة رطوبة بسيطة في زاوية الصالة.',
    image: SAMPLE_WORK_SVG_1,
    preferredTime: 'غداً',
    customerName: 'أحمد العولقي',
    customerWhatsapp: '771889900',
    status: 'new',
    commissionPaid: false,
    createdAt: hoursAgo(2),
  },
  {
    id: 'AWN-1002',
    profession: 'plumber',
    location: 'عدن - المنصورة / بلوك 4',
    description: 'تسرب في ماسورة الخزان العلوي مع الحاجة لتبديل محبس رئيسي ومضخة مياه.',
    preferredTime: 'اليوم',
    customerName: 'سعيد باوزير',
    customerWhatsapp: '734556677',
    status: 'assigned',
    assignedWorkerId: 'WRK-103',
    commissionAmount: 3000,
    commissionPaid: false,
    createdAt: hoursAgo(16),
  },
  {
    id: 'AWN-1001',
    profession: 'debris_removal',
    location: 'صنعاء - الصافية / جوار جامع الخير',
    description: 'إخراج مخلفات تكسير حمام من الدور الثالث مع أكياس بقايا البلاط.',
    preferredTime: 'خلال هذا الأسبوع',
    customerName: 'نبيلة الهمداني',
    customerWhatsapp: '775223344',
    status: 'completed',
    assignedWorkerId: 'WRK-104',
    commissionAmount: 4000,
    commissionPaid: true,
    createdAt: hoursAgo(50),
  },
];
