/** الحد الأقصى الموحّد لطول النبذة المهنية لمقدّم الخدمة (مطابق لقاعدة البيانات). */
export const MAX_WORKER_BIO_LENGTH = 300;

/** رقم الواتساب والاتصال الموحّد لمنصة عون. */
export const UNIFIED_SUPPORT_PHONE = '774347612';
export const UNIFIED_SUPPORT_WHATSAPP_INTL = '967774347612';

/** ساعات العمل المعتمدة. */
export const NORMAL_WORKING_HOURS_TEXT = 'يومياً من 5:00 صباحاً حتى 10:00 مساءً';
export const EMERGENCY_WORKING_HOURS_TEXT =
  'خدمة الطوارئ متاحة 24 ساعة (وصول خلال ساعة إلى ساعتين)';

/** القيم الافتراضية للعمولات والولاء والخمول والإنذارات (النسخة 6.1). */
export const DEFAULT_CUSTOMER_NORMAL_COMMISSION_TYPE = 'percentage' as const;
export const DEFAULT_CUSTOMER_NORMAL_COMMISSION_VALUE = 10;
export const DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_TYPE = 'percentage' as const;
export const DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_VALUE = 10;
export const DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_TYPE = 'percentage' as const;
export const DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_VALUE = 25;
export const DEFAULT_EMPLOYEE_COMMISSION_TYPE = 'fixed' as const;
export const DEFAULT_EMPLOYEE_COMMISSION_VALUE = 0;

export const DEFAULT_LOYALTY_ORDERS_THRESHOLD = 3;
export const DEFAULT_LOYALTY_DISCOUNT_CAP = 2500;
export const DEFAULT_INACTIVITY_NO_RESPONSE_THRESHOLD = 4;
export const MAX_ACTIVE_WORKER_WARNINGS_BEFORE_SUSPEND = 3;

/** القيم الافتراضية لتحديثات تطبيق أندرويد (APK) ووضع الصيانة. */
export const DEFAULT_APK_DOWNLOAD_URL =
  'https://github.com/alsbrymjd8-lab/ymen-awn/releases/download/latest/awn.apk';
export const DEFAULT_APP_LATEST_VERSION = '1.0.0';
export const DEFAULT_APP_LATEST_VERSION_CODE = 1;
export const DEFAULT_APP_MIN_SUPPORTED_VERSION_CODE = 1;
export const DEFAULT_APP_UPDATE_MODE = 'none' as const;
export const DEFAULT_MAINTENANCE_MODE = 'off' as const;
export const DEFAULT_MAINTENANCE_MESSAGE =
  'نقوم حالياً بأعمال صيانة وتطوير لتحسين تجربتكم في «عون». سنعود للعمل خلال وقت قصير.';
export const DEFAULT_PAUSE_ORDERS_MESSAGE =
  'استقبال الطلبات الجديدة متوقف مؤقتاً في الوقت الحالي. الطلبات القائمة والمحادثات مستمرة بشكل طبيعي.';

/** حدود الرفع وصيغ الملفات المسموحة. */
export const MAX_UPLOAD_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;
export const ALLOWED_PDF_MIME_TYPES = ['application/pdf'] as const;
export const ALLOWED_CERTIFICATE_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
