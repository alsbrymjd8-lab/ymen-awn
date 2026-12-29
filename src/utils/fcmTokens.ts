const MAX_STORED_FCM_TOKENS = 10;

/**
 * Merges a new FCM registration token into an existing list without duplicates,
 * keeping the most recent tokens up to a safe cap.
 */
export function mergeUniqueFcmToken(existing: unknown, token: string): string[] {
  const cleanToken = token.trim();
  const normalized = Array.isArray(existing)
    ? existing.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim())
    : [];

  if (!cleanToken) {
    return Array.from(new Set(normalized)).slice(-MAX_STORED_FCM_TOKENS);
  }

  return [...Array.from(new Set(normalized)).filter((item) => item !== cleanToken), cleanToken].slice(
    -MAX_STORED_FCM_TOKENS
  );
}
