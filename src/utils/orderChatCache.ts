import type { OrderMessageRecord } from '../types';

/**
 * ذاكرة مؤقتة داخل الجلسة فقط (RAM Map) لعرض آخر رسائل الدردشة فوراً (0ms)
 * دون تخزين أي نصوص أو بيانات حساسة في localStorage.
 */
const chatMessagesMemoryCache = new Map<string, OrderMessageRecord[]>();

export function buildOrderChatCacheKey(
  role: 'customer' | 'worker',
  identifier: string
): string {
  const clean = identifier.trim();
  if (!clean) return '';
  return role === 'customer'
    ? `customer:${clean.toUpperCase()}`
    : `worker:${clean}`;
}

export function getCachedOrderMessages(cacheKey: string): OrderMessageRecord[] | undefined {
  if (!cacheKey) return undefined;
  return chatMessagesMemoryCache.get(cacheKey);
}

export function setCachedOrderMessages(
  cacheKey: string,
  messages: OrderMessageRecord[]
): void {
  if (!cacheKey) return;
  chatMessagesMemoryCache.set(cacheKey, messages);
}

export function clearWorkerOrderChatCache(): void {
  for (const key of chatMessagesMemoryCache.keys()) {
    if (key.startsWith('worker:')) {
      chatMessagesMemoryCache.delete(key);
    }
  }
}

export function clearAllOrderChatCache(): void {
  chatMessagesMemoryCache.clear();
}
