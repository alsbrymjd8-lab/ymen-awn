import { Capacitor } from '@capacitor/core';

/**
 * تهيئة تسجيل إشعارات الدفع (FCM) للعمال عبر Capacitor عند توفر @capacitor/push-notifications
 * وملف google-services.json في تطبيق الأندرويد.
 *
 * يتخطى التنفيذ بصمت دون أي أخطاء على الويب أو عند عدم ربط Firebase بعد.
 */
export async function registerWorkerPushNotifications(
  onToken: (token: string) => Promise<void> | void
): Promise<{ registered: boolean; reason?: string }> {
  try {
    if (!Capacitor.isNativePlatform()) {
      return { registered: false, reason: 'web-platform' };
    }

    // Read plugin dynamically from Capacitor runtime registry to avoid hard build dependency
    // before @capacitor/push-notifications and Firebase are installed.
    const capWithPlugins = Capacitor as unknown as {
      isPluginAvailable?: (name: string) => boolean;
      Plugins?: Record<
        string,
        {
          checkPermissions?: () => Promise<{ receive?: string }>;
          requestPermissions?: () => Promise<{ receive?: string }>;
          register?: () => Promise<void>;
          addListener?: (
            event: string,
            cb: (payload: { value?: string }) => void
          ) => Promise<unknown>;
        }
      >;
    };

    if (!capWithPlugins.isPluginAvailable?.('PushNotifications')) {
      return { registered: false, reason: 'plugin-not-installed' };
    }

    const push = capWithPlugins.Plugins?.PushNotifications;
    if (!push?.requestPermissions || !push?.register || !push?.addListener) {
      return { registered: false, reason: 'plugin-incomplete' };
    }

    const current = await push.checkPermissions?.();
    let receive = current?.receive;
    if (receive !== 'granted') {
      const requested = await push.requestPermissions();
      receive = requested?.receive;
    }
    if (receive !== 'granted') {
      return { registered: false, reason: 'permission-denied' };
    }

    await push.addListener('registration', (tokenEvent) => {
      const value = tokenEvent?.value?.trim();
      if (value) {
        void onToken(value);
      }
    });

    await push.register();
    return { registered: true };
  } catch {
    return { registered: false, reason: 'firebase-not-configured' };
  }
}
