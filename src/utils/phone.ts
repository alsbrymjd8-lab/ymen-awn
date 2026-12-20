const ARABIC_DIGITS: Record<string, string> = {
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
};

/**
 * Converts Arabic-Indic numerals to Western digits and strips formatting/country prefix.
 */
export function normalizeYemeniPhone(raw: string): string {
  const withEnglishDigits = raw
    .trim()
    .replace(/[٠-٩]/g, (digit) => ARABIC_DIGITS[digit] ?? digit)
    .replace(/[\s\-()]/g, '');

  let cleaned = withEnglishDigits;
  if (cleaned.startsWith('+967')) {
    cleaned = cleaned.slice(4);
  } else if (cleaned.startsWith('00967')) {
    cleaned = cleaned.slice(5);
  } else if (cleaned.startsWith('967') && cleaned.length >= 12) {
    cleaned = cleaned.slice(3);
  }

  if (cleaned.startsWith('0') && cleaned.length === 10) {
    cleaned = cleaned.slice(1);
  }

  return cleaned;
}

/**
 * Validates standard 9-digit Yemeni mobile numbers (77, 78, 73, 71, 70).
 */
export function isValidYemeniPhone(raw: string): boolean {
  const normalized = normalizeYemeniPhone(raw);
  return /^7[01378]\d{7}$/.test(normalized);
}

/**
 * Builds a wa.me link with Yemeni country code (+967).
 */
export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeYemeniPhone(phone);
  const fullNumber = normalized.startsWith('967') ? normalized : `967${normalized}`;
  return `https://wa.me/${fullNumber}?text=${encodeURIComponent(message)}`;
}

export function formatDisplayPhone(raw: string): string {
  const n = normalizeYemeniPhone(raw);
  if (n.length === 9) {
    return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
  }
  return raw;
}
