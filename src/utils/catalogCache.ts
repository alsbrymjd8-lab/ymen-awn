const CATALOG_CACHE_PREFIX = 'awn_catalog_cache_v1_';

export type PublicCatalogCacheKey =
  | 'governorates'
  | 'districts'
  | 'trade_categories'
  | 'trades'
  | 'settings';

/**
 * قراءة آخر نسخة مخزّنة بنجاح من الكتالوج أو الإعدادات العامة من localStorage
 * لتسريع العرض عند الشبكة الضعيفة أو الانقطاع اللحظي (بيانات عامة غير حساسة فقط).
 */
export function readCatalogCache<T>(key: PublicCatalogCacheKey): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${CATALOG_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; data?: T } | null;
    if (!parsed || parsed.data === undefined) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function writeCatalogCache<T>(key: PublicCatalogCacheKey, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${CATALOG_CACHE_PREFIX}${key}`,
      JSON.stringify({ savedAt: Date.now(), data })
    );
  } catch {
    // Ignore storage quota/availability errors
  }
}
