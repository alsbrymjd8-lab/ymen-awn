import { normalizeArabic } from './arabicSearch';

export interface ChatFilterCheckResult {
  blocked: boolean;
  violation_type:
    | 'social_handle'
    | 'external_link'
    | 'phone_number'
    | 'digit_sequence'
    | 'evasion_phrase'
    | null;
  matched_reason: string | null;
}

const ARABIC_PERSIAN_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

const DIACRITICS_TATWEEL_ZW_RE =
  /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;

const EVASION_PHRASES = [
  'رقمي',
  'واتس',
  'واتساب',
  'تيليجرام',
  'تلقرام',
  'تواصل بره',
  'خارج التطبيق',
  'انستا',
  'فيسبوك',
  'صفر سبعه',
  'سبعه سبعه',
  'سبعه ثلاثه',
  'سبعه واحد',
];

function toWesternDigits(text: string): string {
  return text.replace(
    /[٠-٩۰-۹]/g,
    (ch) => ARABIC_PERSIAN_DIGITS[ch] ?? ch
  );
}

/**
 * مرآة مطابقة تماماً لدالة SQL `check_chat_message_content(p_text)`:
 * - تحوّل الأرقام العربية والفارسية (٠-٩ و۰-۹) إلى 0-9.
 * - تزيل التطويل والتشكيل وعلامات العرض الصفرية والمسافات والفواصل.
 * - تحجب: بادئات (967 متبوعاً بـ 70/71/73/77/78، أو 70/71/73/77/78 + 5 أرقام فأكثر)،
 *   أي تسلسل من 8 أرقام متتالية فأكثر، الروابط والنطاقات، الرمز @، وعبارات التحايل.
 */
export function checkChatMessageContent(text: string): ChatFilterCheckResult {
  const raw = text ?? '';
  const clean = toWesternDigits(raw)
    .toLowerCase()
    .replace(DIACRITICS_TATWEEL_ZW_RE, '')
    .replace(/\s+/g, ' ')
    .trim();

  const compact = clean.replace(/[\s.\-_/+(),،؛:]+/g, '');

  if (clean.includes('@')) {
    return {
      blocked: true,
      violation_type: 'social_handle',
      matched_reason: 'ممنوع إرسال معرفات أو علامة @ داخل الدردشة.',
    };
  }

  if (
    /(https?:\/\/|www\.|wa\.me|t\.me|bit\.ly|\.(com|ye|net|org|me|io)(?:[^a-z0-9]|$))/i.test(
      clean
    ) ||
    /(https?:\/\/|www\.|wame\/|tme\/|bitly\/)/i.test(compact)
  ) {
    return {
      blocked: true,
      violation_type: 'external_link',
      matched_reason: 'ممنوع إرسال الروابط أو النطاقات الخارجية داخل الدردشة.',
    };
  }

  if (/9677[01378]/.test(compact) || /7[01378]\d{5,}/.test(compact)) {
    return {
      blocked: true,
      violation_type: 'phone_number',
      matched_reason: 'ممنوع مشاركة أرقام الهواتف أو بادئات الاتصال داخل الدردشة.',
    };
  }

  if (/\d{8,}/.test(compact)) {
    return {
      blocked: true,
      violation_type: 'digit_sequence',
      matched_reason: 'ممنوع إرسال تسلسلات أرقام طويلة (8 أرقام فأكثر) داخل الدردشة.',
    };
  }

  const arNorm = normalizeArabic(toWesternDigits(raw));
  for (const phrase of EVASION_PHRASES) {
    if (arNorm.includes(phrase)) {
      return {
        blocked: true,
        violation_type: 'evasion_phrase',
        matched_reason: 'تم رصد عبارة تشير إلى التواصل خارج تطبيق عون.',
      };
    }
  }

  return {
    blocked: false,
    violation_type: null,
    matched_reason: null,
  };
}

/**
 * فحص النصوص المهنية (النبذة، وصف الأعمال، البيان الرقمي للسيرة الذاتية)
 * لمنع كتابة أرقام الهواتف أو الإيميلات أو الروابط الخارجية.
 */
export function checkProfileTextForContactInfo(
  text: string | null | undefined
): { blocked: boolean; reason: string | null } {
  const raw = (text ?? '').trim();
  if (!raw) return { blocked: false, reason: null };

  const clean = toWesternDigits(raw)
    .toLowerCase()
    .replace(DIACRITICS_TATWEEL_ZW_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
  const compact = clean.replace(/[\s.\-_/+(),،؛:]+/g, '');

  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(clean) || clean.includes('@')) {
    return {
      blocked: true,
      reason: 'يُمنع كتابة البريد الإلكتروني أو رمز @ داخل النبذة أو السيرة الذاتية.',
    };
  }

  if (
    /(https?:\/\/|www\.|wa\.me|t\.me|bit\.ly|linkedin\.com|facebook\.com|instagram\.com|\.(com|ye|net|org|me|io)(?:[^a-z0-9]|$))/i.test(
      clean
    )
  ) {
    return {
      blocked: true,
      reason: 'يُمنع كتابة الروابط أو النطاقات الخارجية داخل النبذة أو السيرة الذاتية.',
    };
  }

  if (/9677[01378]/.test(compact) || /7[01378]\d{5,}/.test(compact) || /\d{8,}/.test(compact)) {
    return {
      blocked: true,
      reason: 'يُمنع كتابة أرقام الهواتف أو التواصل المباشر داخل النبذة أو السيرة الذاتية.',
    };
  }

  return { blocked: false, reason: null };
}

export function checkCvStatementForContactInfo(statement: {
  summary?: string;
  work_experiences?: string[];
  courses?: string[];
  languages?: string[];
} | null | undefined): { blocked: boolean; reason: string | null } {
  if (!statement) return { blocked: false, reason: null };
  const parts = [
    statement.summary ?? '',
    ...(statement.work_experiences ?? []),
    ...(statement.courses ?? []),
    ...(statement.languages ?? []),
  ];
  for (const part of parts) {
    const check = checkProfileTextForContactInfo(part);
    if (check.blocked) return check;
  }
  return { blocked: false, reason: null };
}
