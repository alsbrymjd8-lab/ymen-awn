import type { UserRole } from '../types';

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

export const WORKER_EMAIL_DOMAIN = 'workers.awn-app.ye';
export const AGENT_EMAIL_DOMAIN = 'agents.awn-app.ye';

/**
 * Normalizes a Yemeni mobile number to canonical international digits without "+" or spaces.
 * Examples:
 * - "774347612"     -> "967774347612"
 * - "0774347612"    -> "967774347612"
 * - "+967774347612" -> "967774347612"
 * - "00967774347612"-> "967774347612"
 * - "967774347612"  -> "967774347612"
 */
export function canonicalYemeniPhone(raw: string): string {
  const digitsOnly = raw
    .trim()
    .replace(/[٠-٩]/g, (digit) => ARABIC_DIGITS[digit] ?? digit)
    .replace(/\D/g, '');

  if (!digitsOnly) return '';

  let local = digitsOnly;
  if (local.startsWith('00967')) {
    local = local.slice(5);
  } else if (local.startsWith('967') && local.length >= 12) {
    local = local.slice(3);
  }

  if (local.startsWith('0') && local.length === 10) {
    local = local.slice(1);
  }

  if (/^7[01378]\d{7}$/.test(local)) {
    return `967${local}`;
  }

  // If the input already starts with 967 and is 12 digits, preserve it as-is.
  if (digitsOnly.startsWith('967') && digitsOnly.length === 12) {
    return digitsOnly;
  }

  return digitsOnly;
}

/**
 * Validates that a phone number resolves to a canonical 12-digit Yemeni mobile number.
 */
export function isValidCanonicalYemeniPhone(raw: string): boolean {
  return /^9677[01378]\d{7}$/.test(canonicalYemeniPhone(raw));
}

/**
 * Builds the deterministic internal auth email for a worker (no SMS/OTP required).
 * Format: w_<967xxxxxxxxx>@workers.awn-app.ye
 */
export function workerPhoneToAuthEmail(rawPhone: string): string {
  const phone = canonicalYemeniPhone(rawPhone);
  if (!/^9677[01378]\d{7}$/.test(phone)) {
    throw new Error('رقم الهاتف اليمني غير صالح لتوليد معرّف الدخول.');
  }
  return `w_${phone}@${WORKER_EMAIL_DOMAIN}`;
}

/**
 * Builds the deterministic internal auth email for an agent when logging in by phone.
 * If the user supplies a normal email address, it is normalized and returned directly.
 */
export function agentIdentifierToAuthEmail(identifier: string): string {
  const trimmed = identifier.trim().toLowerCase();
  if (trimmed.includes('@')) {
    return trimmed;
  }
  const phone = canonicalYemeniPhone(trimmed);
  if (!/^9677[01378]\d{7}$/.test(phone)) {
    throw new Error('أدخل بريداً إلكترونياً صالحاً أو رقم هاتف يمنياً صحيحاً.');
  }
  return `a_${phone}@${AGENT_EMAIL_DOMAIN}`;
}

/**
 * Resolves a user-entered login identifier (email or Yemeni phone) to the Supabase Auth email.
 */
export function resolveAuthEmail(identifier: string, role?: UserRole): string {
  const trimmed = identifier.trim().toLowerCase();
  if (trimmed.includes('@')) {
    return trimmed;
  }
  if (role === 'worker') {
    return workerPhoneToAuthEmail(trimmed);
  }
  if (role === 'agent') {
    return agentIdentifierToAuthEmail(trimmed);
  }
  // Default phone-based identity falls back to worker format when role isn't specified.
  return workerPhoneToAuthEmail(trimmed);
}

/**
 * Extracts the canonical phone from an internal worker/agent email, if applicable.
 */
export function extractPhoneFromAuthEmail(email: string): string | null {
  const match = email
    .trim()
    .toLowerCase()
    .match(/^[wa]_(967\d{9})@(?:workers|agents)\.awn-app\.ye$/);
  return match ? match[1] : null;
}

export function isInternalAuthEmail(email: string): boolean {
  return extractPhoneFromAuthEmail(email) !== null;
}
