const NETWORK_ERROR_RE =
  /(failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|timed out|etimedout|econn|err_internet_disconnected|err_network|aborterror)/i;

/**
 * يميّز أخطاء انقطاع أو بطء الشبكة لعرض رسالة عربية مفهومة مع خيار إعادة المحاولة دون مسح البيانات.
 */
export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return NETWORK_ERROR_RE.test(msg);
}

export function toArabicNetworkErrorMessage(
  err: unknown,
  fallbackMessage: string
): string {
  if (isNetworkError(err)) {
    return 'تعذّر الاتصال بالإنترنت أو الخادم، يرجى التحقق من الشبكة والمحاولة مجدداً دون فقدان بياناتك.';
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallbackMessage;
}
