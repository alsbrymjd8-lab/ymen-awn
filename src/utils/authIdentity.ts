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

export const WORKER_EMAIL_DOMAIN = 'workers.awn-app.ye';
export const AGENT_EMAIL_DOMAIN = 'agents.awn-app.ye';

const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

/**
 * Normalizes an agent username: trimmed, lowercase, whitespace stripped.
 */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '');
}

/**
 * Validates username format (3-32 ASCII lowercase letters, digits, dot, underscore, hyphen).
 */
export function isValidUsername(raw: string): boolean {
  return USERNAME_PATTERN.test(normalizeUsername(raw));
}

/**
 * Returns true if the input consists purely of phone-like characters (digits, +, spaces, dashes, parens).
 */
export function looksLikeYemeniPhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('@')) return false;
  if (!/^[0-9٠-٩۰-۹+\s\-()]+$/.test(trimmed)) return false;
  return isValidCanonicalYemeniPhone(trimmed);
}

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
    .replace(/[٠-٩۰-۹]/g, (digit) => ARABIC_DIGITS[digit] ?? digit)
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
 * Builds the deterministic internal auth email for an agent username.
 * Format: au_<username>@agents.awn-app.ye
 */
export function agentUsernameToAuthEmail(rawUsername: string): string {
  const username = normalizeUsername(rawUsername);
  if (!isValidUsername(username)) {
    throw new Error('اسم المستخدم غير صالح (3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً أو _ . - بدون مسافات).');
  }
  return `au_${username}@${AGENT_EMAIL_DOMAIN}`;
}

/**
 * Builds the deterministic internal auth email for an agent when logging in by phone, username, or email.
 * If the user supplies a normal email address, it is normalized and returned directly.
 */
export function agentIdentifierToAuthEmail(identifier: string): string {
  const trimmed = identifier.trim().toLowerCase();
  if (trimmed.includes('@')) {
    return trimmed;
  }
  if (looksLikeYemeniPhone(trimmed)) {
    const phone = canonicalYemeniPhone(trimmed);
    return `a_${phone}@${AGENT_EMAIL_DOMAIN}`;
  }
  if (isValidUsername(trimmed)) {
    return agentUsernameToAuthEmail(trimmed);
  }
  throw new Error('أدخل رقم هاتف يمنياً صحيحاً أو اسم مستخدم صالحاً (بدون مسافات).');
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
