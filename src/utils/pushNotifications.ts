import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { PushNotifications, type RegistrationError, type Token } from '@capacitor/push-notifications';

export const WORKER_PUSH_CHANNEL_ID = 'awn_orders';
const REGISTRATION_TIMEOUT_MS = 15_000;

export type WorkerPushStatus =
  | 'idle'
  | 'checking'
  | 'enabled'
  | 'needs_permission'
  | 'error'
  | 'unsupported';

export interface WorkerPushState {
  status: WorkerPushStatus;
  errorMessage: string | null;
  tokenPreview: string | null;
}

export interface RegisterWorkerPushOptions {
  onToken: (token: string) => Promise<void>;
  onBackgroundSync?: (nextState: WorkerPushState) => void;
  onPushReceived?: () => void;
}

let activeRegistrationHandle: PluginListenerHandle | null = null;
let activeErrorHandle: PluginListenerHandle | null = null;
let activePushReceivedHandle: PluginListenerHandle | null = null;

function summarizePushError(raw: unknown): string {
  const message =
    raw instanceof Error
      ? raw.message
      : typeof raw === 'string'
        ? raw
        : typeof raw === 'object' && raw !== null && 'error' in raw
          ? String((raw as { error?: unknown }).error ?? '')
          : '';
  const trimmed = message.trim();
  if (!trimmed) {
    return 'تعذّر تسجيل إشعارات الهاتف حالياً.';
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes('default firebaseapp') || lower.includes('google-services')) {
    return 'إعدادات Firebase غير مفعّلة في هذا البناء.';
  }
  if (
    lower.includes('service_not_available') ||
    lower.includes('fis_auth_error') ||
    lower.includes('authentication_failed')
  ) {
    return 'تعذّر الاتصال بخدمة إشعارات Google.';
  }
  if (lower.includes('network') || lower.includes('failed to fetch') || lower.includes('timeout')) {
    return 'تعذّر الاتصال بالشبكة لحفظ رمز الإشعارات.';
  }

  return trimmed.length > 96 ? `${trimmed.slice(0, 93)}...` : trimmed;
}

async function clearPushListeners(): Promise<void> {
  const handles = [
    activeRegistrationHandle,
    activeErrorHandle,
    activePushReceivedHandle,
  ];
  activeRegistrationHandle = null;
  activeErrorHandle = null;
  activePushReceivedHandle = null;
  await Promise.all(
    handles.map(async (handle) => {
      if (!handle) return;
      try {
        await handle.remove();
      } catch {
        // ignore listener cleanup errors
      }
    })
  );
}

export async function cleanupWorkerPushListeners(): Promise<void> {
  await clearPushListeners();
}

/**
 * تهيئة قناة الإشعارات عالية الأهمية على أندرويد، طلب الإذن، والتسجيل في FCM
 * ثم حفظ الرمز عبر onToken دون إخفاء أي خطأ.
 */
export async function registerWorkerPushNotifications({
  onToken,
  onBackgroundSync,
  onPushReceived,
}: RegisterWorkerPushOptions): Promise<WorkerPushState> {
  if (!Capacitor.isNativePlatform()) {
    return { status: 'unsupported', errorMessage: null, tokenPreview: null };
  }

  if (!Capacitor.isPluginAvailable('PushNotifications')) {
    return {
      status: 'error',
      errorMessage: 'إضافة الإشعارات غير مفعّلة في هذه النسخة.',
      tokenPreview: null,
    };
  }

  try {
    if (Capacitor.getPlatform() === 'android') {
      await PushNotifications.createChannel({
        id: WORKER_PUSH_CHANNEL_ID,
        name: 'طلبات عون',
        description: 'إشعارات الطلبات الجديدة وتحديثات الحالة',
        importance: 4,
        visibility: 1,
        vibration: true,
        lights: true,
      });
    }

    const current = await PushNotifications.checkPermissions();
    let receive = current.receive;
    if (receive !== 'granted') {
      const requested = await PushNotifications.requestPermissions();
      receive = requested.receive;
    }

    if (receive !== 'granted') {
      return {
        status: 'needs_permission',
        errorMessage:
          receive === 'denied'
            ? 'إذن الإشعارات مرفوض من إعدادات الهاتف.'
            : 'يتطلب الموافقة على إذن الإشعارات.',
        tokenPreview: null,
      };
    }

    await clearPushListeners();

    return await new Promise<WorkerPushState>((resolve) => {
      let settled = false;
      const finish = (result: WorkerPushState) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeoutId);
          resolve(result);
        } else {
          onBackgroundSync?.(result);
        }
      };

      const timeoutId = setTimeout(() => {
        finish({
          status: 'error',
          errorMessage: 'انتهت مهلة الحصول على رمز الإشعارات.',
          tokenPreview: null,
        });
      }, REGISTRATION_TIMEOUT_MS);

      void (async () => {
        try {
          activeRegistrationHandle = await PushNotifications.addListener(
            'registration',
            (tokenEvent: Token) => {
              const token = tokenEvent?.value?.trim();
              if (!token) {
                finish({
                  status: 'error',
                  errorMessage: 'تم استلام رمز إشعارات فارغ.',
                  tokenPreview: null,
                });
                return;
              }

              void onToken(token)
                .then(() => {
                  finish({
                    status: 'enabled',
                    errorMessage: null,
                    tokenPreview: token.slice(-8),
                  });
                })
                .catch((err: unknown) => {
                  console.error('[awn-push] Failed saving FCM token:', err);
                  finish({
                    status: 'error',
                    errorMessage: summarizePushError(err),
                    tokenPreview: null,
                  });
                });
            }
          );

          activeErrorHandle = await PushNotifications.addListener(
            'registrationError',
            (errEvent: RegistrationError) => {
              console.error('[awn-push] FCM registrationError:', errEvent);
              finish({
                status: 'error',
                errorMessage: summarizePushError(errEvent),
                tokenPreview: null,
              });
            }
          );

          if (onPushReceived) {
            activePushReceivedHandle = await PushNotifications.addListener(
              'pushNotificationReceived',
              () => {
                onPushReceived();
              }
            );
          }

          await PushNotifications.register();
        } catch (err) {
          console.error('[awn-push] PushNotifications.register failed:', err);
          finish({
            status: 'error',
            errorMessage: summarizePushError(err),
            tokenPreview: null,
          });
        }
      })();
    });
  } catch (err) {
    console.error('[awn-push] Unexpected push setup error:', err);
    return {
      status: 'error',
      errorMessage: summarizePushError(err),
      tokenPreview: null,
    };
  }
}
