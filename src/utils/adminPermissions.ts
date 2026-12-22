import type { Profile } from '../types';

/**
 * دالة التحقق المركزية لصلاحيات لوحة الإدارة.
 * حالياً جميع أعضاء الفريق يعملون بصلاحية admin الكاملة.
 * البنية جاهزة للتوسع مستقبلاً (مثل إضافة دور sub_admin) دون إعادة كتابة الواجهة.
 */
export function hasAdminAccess(profile: Profile | null | undefined): boolean {
  if (!profile || !profile.is_active) return false;
  return profile.role === 'admin';
}

export function getAdminRoleLabel(profile: Profile | null | undefined): string {
  if (!hasAdminAccess(profile)) return '';
  return 'إدارة كاملة';
}
