import { useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Download, ShieldAlert, Sparkles } from 'lucide-react';
import type { AppSettings } from '../types';
import {
  DEFAULT_APK_DOWNLOAD_URL,
  DEFAULT_APP_LATEST_VERSION,
  DEFAULT_APP_LATEST_VERSION_CODE,
  DEFAULT_APP_MIN_SUPPORTED_VERSION_CODE,
} from '../utils/constants';
import { Logo } from './Logo';

const DISMISSED_UPDATE_KEY = 'awn-dismissed-update-code';

interface AppUpdateModalProps {
  settings: AppSettings | null;
}

function readDismissedVersionCode(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DISMISSED_UPDATE_KEY);
    if (!raw) return null;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/**
 * نافذة إشعار التحديث داخل تطبيق أندرويد (APK) فقط عبر قراءة App.getInfo().build.
 * لا تظهر أبداً على متصفح الويب العادي.
 */
export function AppUpdateModal({ settings }: AppUpdateModalProps) {
  const [isNative] = useState(() => Capacitor.isNativePlatform());
  const [currentVersionCode, setCurrentVersionCode] = useState<number | null>(null);
  const [dismissedCode, setDismissedCode] = useState<number | null>(readDismissedVersionCode);

  useEffect(() => {
    if (!isNative) return;
    let active = true;

    void CapApp.getInfo()
      .then((info) => {
        if (!active) return;
        const parsed = Number.parseInt(String(info.build ?? '').trim(), 10);
        if (Number.isFinite(parsed) && parsed > 0) {
          setCurrentVersionCode(parsed);
        }
      })
      .catch(() => {
        // Ignore if native app info cannot be read
      });

    return () => {
      active = false;
    };
  }, [isNative]);

  if (!isNative || !settings || currentVersionCode === null) {
    return null;
  }

  const updateMode = settings.app_update_mode ?? 'none';
  if (updateMode === 'none') {
    return null;
  }

  const latestCode = Math.max(
    1,
    Math.floor(settings.app_latest_version_code ?? DEFAULT_APP_LATEST_VERSION_CODE)
  );
  const minSupportedCode = Math.max(
    1,
    Math.floor(
      settings.app_min_supported_version_code ?? DEFAULT_APP_MIN_SUPPORTED_VERSION_CODE
    )
  );

  const isForce =
    updateMode === 'force' &&
    (currentVersionCode < latestCode || currentVersionCode < minSupportedCode);
  const isOptional =
    updateMode === 'optional' &&
    currentVersionCode < latestCode &&
    dismissedCode !== latestCode;

  if (!isForce && !isOptional) {
    return null;
  }

  const latestVersionLabel =
    settings.app_latest_version?.trim() || DEFAULT_APP_LATEST_VERSION;
  const rawUrl = settings.app_update_url?.trim() || DEFAULT_APK_DOWNLOAD_URL;
  const updateUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : DEFAULT_APK_DOWNLOAD_URL;
  const updateMessage =
    settings.app_update_message?.trim() ||
    (isForce
      ? 'يتوفر إصدار جديد ومهم من تطبيق «عون» يتضمن تحسينات أساسية للاستقرار والأمان. يرجى التحديث للمتابعة.'
      : 'يتوفر إصدار أحدث من تطبيق «عون» مع تحسينات في الأداء والسرعة وتجربة الاستخدام.');

  const handleDismiss = () => {
    if (isForce) return;
    try {
      window.localStorage.setItem(DISMISSED_UPDATE_KEY, String(latestCode));
    } catch {
      // Ignore storage write errors
    }
    setDismissedCode(latestCode);
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-update-modal-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-[3px]"
    >
      <div className="w-full max-w-md rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-6 text-right shadow-[var(--shadow-float)]">
        <div className="flex items-center gap-3">
          <Logo size="lg" className="h-14 w-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                isForce
                  ? 'bg-[var(--brand-emergency-soft)] text-[var(--brand-emergency)]'
                  : 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]'
              }`}
            >
              {isForce ? (
                <ShieldAlert className="h-3 w-3" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              <span>الإصدار الجديد {latestVersionLabel}</span>
            </span>

            <h2
              id="app-update-modal-title"
              className="mt-1 text-lg font-black text-[var(--text-primary)]"
            >
              {isForce ? 'تحديث مهم متاح' : 'تحديث جديد متاح'}
            </h2>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3.5 text-xs leading-6 text-[var(--text-primary)] sm:text-sm">
          {updateMessage}
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <a
            href={updateUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3 text-sm font-black text-white shadow-sm transition hover:bg-[var(--brand-primary-hover)] active:scale-[0.985]"
          >
            <Download className="h-4.5 w-4.5 shrink-0" />
            <span>تحديث الآن</span>
          </a>

          {!isForce && (
            <button
              type="button"
              onClick={handleDismiss}
              className="min-h-[44px] w-full rounded-2xl border border-[var(--border-soft)] bg-transparent px-4 py-2.5 text-xs font-extrabold text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)] sm:text-sm"
            >
              لاحقاً
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
