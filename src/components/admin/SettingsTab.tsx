import { useCallback, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Link2,
  Loader2,
  Percent,
  Phone,
  RotateCcw,
  Save,
  Wallet,
  Zap,
} from 'lucide-react';
import { isDemoMode } from '../../lib/supabase';
import { dataAdapter, resetDemoPreviewState } from '../../services/dataService';
import { useAppFeedback } from '../ui/AppFeedback';
import type { AppSettings, CommissionType } from '../../types';
import {
  DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_TYPE,
  DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_VALUE,
  DEFAULT_CUSTOMER_NORMAL_COMMISSION_TYPE,
  DEFAULT_CUSTOMER_NORMAL_COMMISSION_VALUE,
  DEFAULT_EMPLOYEE_COMMISSION_TYPE,
  DEFAULT_EMPLOYEE_COMMISSION_VALUE,
  DEFAULT_INACTIVITY_NO_RESPONSE_THRESHOLD,
  DEFAULT_LOYALTY_DISCOUNT_CAP,
  DEFAULT_LOYALTY_ORDERS_THRESHOLD,
  DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_TYPE,
  DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_VALUE,
} from '../../utils/constants';
import { isValidYemeniPhone } from '../../utils/phone';

interface SettingsTabProps {
  settings: AppSettings;
  onRefresh: () => Promise<void>;
}

export function SettingsTab({ settings, onRefresh }: SettingsTabProps) {
  const [whatsappNumber, setWhatsappNumber] = useState(settings.whatsapp_number);
  const [callPhone, setCallPhone] = useState(settings.call_phone);
  const [workingHours, setWorkingHours] = useState(settings.working_hours_text);
  const [emergencyHours, setEmergencyHours] = useState(settings.emergency_hours_text);
  const [emergencyNote, setEmergencyNote] = useState(settings.emergency_note);
  const [walletName, setWalletName] = useState(settings.payment_wallet_name);
  const [walletNumber, setWalletNumber] = useState(settings.payment_wallet_number);
  const [walletHolder, setWalletHolder] = useState(settings.payment_wallet_holder);
  const [walletInstructions, setWalletInstructions] = useState(settings.payment_instructions);
  const [apkDownloadUrl, setApkDownloadUrl] = useState(settings.apk_download_url);

  // إعدادات العمولات والتشغيل (v6.1)
  const [custNormalType, setCustNormalType] = useState<CommissionType>(
    settings.customer_normal_commission_type ?? DEFAULT_CUSTOMER_NORMAL_COMMISSION_TYPE
  );
  const [custNormalValue, setCustNormalValue] = useState(
    String(settings.customer_normal_commission_value ?? DEFAULT_CUSTOMER_NORMAL_COMMISSION_VALUE)
  );
  const [workerNoDashType, setWorkerNoDashType] = useState<CommissionType>(
    settings.worker_no_dashboard_commission_type ?? DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_TYPE
  );
  const [workerNoDashValue, setWorkerNoDashValue] = useState(
    String(
      settings.worker_no_dashboard_commission_value ?? DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_VALUE
    )
  );
  const [custEmergType, setCustEmergType] = useState<CommissionType>(
    settings.customer_emergency_commission_type ?? DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_TYPE
  );
  const [custEmergValue, setCustEmergValue] = useState(
    String(
      settings.customer_emergency_commission_value ?? DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_VALUE
    )
  );
  const [empCommType, setEmpCommType] = useState<CommissionType>(
    settings.employee_commission_type ?? DEFAULT_EMPLOYEE_COMMISSION_TYPE
  );
  const [empCommValue, setEmpCommValue] = useState(
    String(settings.employee_commission_value ?? DEFAULT_EMPLOYEE_COMMISSION_VALUE)
  );
  const [emergencyEnabled, setEmergencyEnabled] = useState(
    settings.emergency_enabled !== false
  );
  const [loyaltyThreshold, setLoyaltyThreshold] = useState(
    String(settings.loyalty_orders_threshold ?? DEFAULT_LOYALTY_ORDERS_THRESHOLD)
  );
  const [loyaltyCap, setLoyaltyCap] = useState(
    String(settings.loyalty_discount_cap ?? DEFAULT_LOYALTY_DISCOUNT_CAP)
  );
  const [inactivityThreshold, setInactivityThreshold] = useState(
    String(settings.inactivity_no_response_threshold ?? DEFAULT_INACTIVITY_NO_RESPONSE_THRESHOLD)
  );

  const { showAlert, showToast } = useAppFeedback();
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsgRaw] = useState('');
  const [pwError, setPwErrorRaw] = useState('');
  const setPwMsg = useCallback(
    (msg: string) => {
      setPwMsgRaw(msg);
      if (msg) showToast(msg);
    },
    [showToast]
  );
  const setPwError = useCallback(
    (msg: string) => {
      setPwErrorRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsgRaw] = useState('');
  const [errorMsg, setErrorMsgRaw] = useState('');
  const setSavedMsg = useCallback(
    (msg: string) => {
      setSavedMsgRaw(msg);
      if (msg) showToast(msg);
    },
    [showToast]
  );
  const setErrorMsg = useCallback(
    (msg: string) => {
      setErrorMsgRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSavedMsg('');

    if (!isValidYemeniPhone(whatsappNumber)) {
      setErrorMsg('يرجى إدخال رقم واتساب يمني صحيح.');
      return;
    }
    if (!isValidYemeniPhone(callPhone)) {
      setErrorMsg('يرجى إدخال رقم اتصال يمني صحيح.');
      return;
    }

    const parseNonNeg = (raw: string, fallback: number): number => {
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? n : fallback;
    };
    const parseMinOne = (raw: string, fallback: number): number => {
      const n = Math.floor(Number(raw));
      return Number.isFinite(n) && n >= 1 ? n : fallback;
    };

    setSaving(true);
    try {
      await dataAdapter.updateSettings({
        whatsapp_number: whatsappNumber.trim(),
        call_phone: callPhone.trim(),
        working_hours_text: workingHours.trim(),
        emergency_hours_text: emergencyHours.trim(),
        emergency_note: emergencyNote.trim(),
        payment_wallet_name: walletName.trim(),
        payment_wallet_number: walletNumber.trim(),
        payment_wallet_holder: walletHolder.trim(),
        payment_instructions: walletInstructions.trim(),
        apk_download_url: apkDownloadUrl.trim(),
        customer_normal_commission_type: custNormalType,
        customer_normal_commission_value: parseNonNeg(
          custNormalValue,
          DEFAULT_CUSTOMER_NORMAL_COMMISSION_VALUE
        ),
        worker_no_dashboard_commission_type: workerNoDashType,
        worker_no_dashboard_commission_value: parseNonNeg(
          workerNoDashValue,
          DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_VALUE
        ),
        customer_emergency_commission_type: custEmergType,
        customer_emergency_commission_value: parseNonNeg(
          custEmergValue,
          DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_VALUE
        ),
        employee_commission_type: empCommType,
        employee_commission_value: parseNonNeg(
          empCommValue,
          DEFAULT_EMPLOYEE_COMMISSION_VALUE
        ),
        emergency_enabled: emergencyEnabled,
        loyalty_orders_threshold: parseMinOne(
          loyaltyThreshold,
          DEFAULT_LOYALTY_ORDERS_THRESHOLD
        ),
        loyalty_discount_cap: parseNonNeg(loyaltyCap, DEFAULT_LOYALTY_DISCOUNT_CAP),
        inactivity_no_response_threshold: parseMinOne(
          inactivityThreshold,
          DEFAULT_INACTIVITY_NO_RESPONSE_THRESHOLD
        ),
      });
      setSavedMsg('تم حفظ الإعدادات.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر حفظ الإعدادات.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg('');
    setPwError('');
    if (newPassword.trim().length < 8) {
      setPwError('كلمة مرور المدير الجديدة يجب أن تكون 8 خانات على الأقل.');
      return;
    }
    setPwSaving(true);
    try {
      await dataAdapter.updateOwnPassword(newPassword.trim());
      setNewPassword('');
      setPwMsg('تم تحديث كلمة مرور المدير.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'تعذّر تغيير كلمة المرور.');
    } finally {
      setPwSaving(false);
    }
  };

  const handleResetDemo = async () => {
    const confirmed = window.confirm(
      'هل أنت متأكد من إعادة ضبط بيانات المعاينة المحلية؟'
    );
    if (!confirmed) return;
    await resetDemoPreviewState();
    setSavedMsg('تمت إعادة ضبط بيانات المعاينة المحلية.');
    await onRefresh();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)] sm:p-6"
      >
        <div>
          <h2 className="text-base font-black text-[var(--text-primary)] sm:text-lg">
            إعدادات منصة عون
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            تنعكس هذه الإعدادات فوراً في الهيدر والتذييل وشاشة الطلبات والدفع.
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-2xl border border-[var(--brand-emergency)]/30 bg-[var(--brand-emergency-soft)] px-4 py-2.5 text-xs font-bold text-[var(--brand-emergency)]">
            {errorMsg}
          </div>
        )}
        {savedMsg && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
              <Phone className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
              <span>رقم الواتساب</span>
            </label>
            <input
              type="tel"
              dir="ltr"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="774347612"
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-left text-sm font-bold outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
              <Phone className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
              <span>رقم الاتصال</span>
            </label>
            <input
              type="tel"
              dir="ltr"
              value={callPhone}
              onChange={(e) => setCallPhone(e.target.value)}
              placeholder="774347612"
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-left text-sm font-bold outline-none"
              required
            />
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
              نص ساعات العمل العادية
            </label>
            <input
              type="text"
              value={workingHours}
              onChange={(e) => setWorkingHours(e.target.value)}
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-xs font-semibold outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
              نص خدمة الطوارئ (24 ساعة)
            </label>
            <input
              type="text"
              value={emergencyHours}
              onChange={(e) => setEmergencyHours(e.target.value)}
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-xs font-semibold outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
              ملاحظة رسوم الطوارئ (اختياري)
            </label>
            <input
              type="text"
              value={emergencyNote}
              onChange={(e) => setEmergencyNote(e.target.value)}
              placeholder="مثال: تُضاف رسوم استجابة عاجلة حسب المسافة والوقت"
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-xs outline-none"
            />
          </div>
        </div>

        {/* إعدادات العمولات والتشغيل والولاء والخمول (النسخة 6.1) */}
        <div className="space-y-3 rounded-2xl border border-[var(--brand-primary)]/25 bg-[var(--surface-bg)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-[var(--text-primary)]">
              <Percent className="h-4 w-4 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
              <span>إعدادات العمولات والتشغيل (v6.1)</span>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-1.5 text-[11px] font-black">
              <input
                type="checkbox"
                checked={emergencyEnabled}
                onChange={(e) => setEmergencyEnabled(e.target.checked)}
                className="accent-[#D6192C]"
              />
              <Zap className="h-3.5 w-3.5 text-[var(--brand-emergency)]" />
              <span>{emergencyEnabled ? 'الطوارئ مفعّلة' : 'الطوارئ متوقفة'}</span>
            </label>
          </div>

          <p className="text-[11px] leading-5 text-[var(--text-secondary)]">
            عمولة الطوارئ تحلّ محل العمولة العادية ولا تُجمع فوقها. عمولة الحرفي بصاحب لوحة تحكم (with_dashboard) دائماً 0%.
          </p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="space-y-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-2.5">
              <label className="block text-[11px] font-black text-[var(--text-primary)]">
                عمولة العميل العادي
              </label>
              <div className="flex gap-1.5">
                <select
                  value={custNormalType}
                  onChange={(e) => setCustNormalType(e.target.value as CommissionType)}
                  className="rounded-lg border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2 py-1.5 text-[11px] font-bold outline-none"
                >
                  <option value="percentage">نسبة %</option>
                  <option value="fixed">ثابت (ر.ي)</option>
                </select>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={custNormalValue}
                  onChange={(e) => setCustNormalValue(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-1.5 text-xs font-black outline-none"
                />
              </div>
            </div>

            <div className="space-y-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-2.5">
              <label className="block text-[11px] font-black text-[var(--text-primary)]">
                عمولة الحرفي «بدون لوحة تحكم»
              </label>
              <div className="flex gap-1.5">
                <select
                  value={workerNoDashType}
                  onChange={(e) => setWorkerNoDashType(e.target.value as CommissionType)}
                  className="rounded-lg border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2 py-1.5 text-[11px] font-bold outline-none"
                >
                  <option value="percentage">نسبة %</option>
                  <option value="fixed">ثابت (ر.ي)</option>
                </select>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={workerNoDashValue}
                  onChange={(e) => setWorkerNoDashValue(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-1.5 text-xs font-black outline-none"
                />
              </div>
            </div>

            <div className="space-y-1 rounded-xl border border-[var(--brand-emergency)]/30 bg-[var(--surface-card)] p-2.5">
              <label className="block text-[11px] font-black text-[var(--brand-emergency)]">
                عمولة الطوارئ على العميل (بديلة)
              </label>
              <div className="flex gap-1.5">
                <select
                  value={custEmergType}
                  onChange={(e) => setCustEmergType(e.target.value as CommissionType)}
                  className="rounded-lg border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2 py-1.5 text-[11px] font-bold outline-none"
                >
                  <option value="percentage">نسبة %</option>
                  <option value="fixed">ثابت (ر.ي)</option>
                </select>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={custEmergValue}
                  onChange={(e) => setCustEmergValue(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-1.5 text-xs font-black outline-none"
                />
              </div>
            </div>

            <div className="space-y-1 rounded-xl border border-indigo-500/30 bg-[var(--surface-card)] p-2.5">
              <label className="block text-[11px] font-black text-indigo-700 dark:text-indigo-300">
                عمولة توظيف الشركات B2B (على الشركة فقط)
              </label>
              <div className="flex gap-1.5">
                <select
                  value={empCommType}
                  onChange={(e) => setEmpCommType(e.target.value as CommissionType)}
                  className="rounded-lg border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2 py-1.5 text-[11px] font-bold outline-none"
                >
                  <option value="fixed">ثابت (ر.ي)</option>
                  <option value="percentage">نسبة %</option>
                </select>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={empCommValue}
                  onChange={(e) => setEmpCommValue(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-1.5 text-xs font-black outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                عدد الطلبات العادية لاستحقاق الولاء
              </label>
              <input
                type="number"
                min={1}
                value={loyaltyThreshold}
                onChange={(e) => setLoyaltyThreshold(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs font-black outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                سقف إعفاء الولاء (ر.ي)
              </label>
              <input
                type="number"
                min={0}
                value={loyaltyCap}
                onChange={(e) => setLoyaltyCap(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs font-black outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                عتبة الخمول (عدم رد متتالي)
              </label>
              <input
                type="number"
                min={1}
                value={inactivityThreshold}
                onChange={(e) => setInactivityThreshold(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs font-black outline-none"
              />
            </div>
          </div>
        </div>

        {/* بيانات محفظة الاستلام الرسمية */}
        <div className="space-y-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-4">
          <div className="flex items-center gap-1.5 text-xs font-black text-[var(--text-primary)]">
            <Wallet className="h-4 w-4 text-[var(--brand-accent)]" />
            <span>بيانات محفظة الاستلام الرسمية</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              value={walletName}
              onChange={(e) => setWalletName(e.target.value)}
              placeholder="اسم المحفظة (مثلاً: جيب)"
              className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
            />
            <input
              type="text"
              dir="ltr"
              value={walletNumber}
              onChange={(e) => setWalletNumber(e.target.value)}
              placeholder="رقم المحفظة / الحساب"
              className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-left text-xs font-bold outline-none"
            />
            <input
              type="text"
              value={walletHolder}
              onChange={(e) => setWalletHolder(e.target.value)}
              placeholder="اسم المستلم"
              className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
            />
          </div>
          <textarea
            rows={2}
            value={walletInstructions}
            onChange={(e) => setWalletInstructions(e.target.value)}
            placeholder="تعليمات التحويل للعميل (اختياري)..."
            className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
            <Link2 className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
            <span>رابط تحميل تطبيق أندرويد (APK)</span>
          </label>
          <input
            type="url"
            dir="ltr"
            value={apkDownloadUrl}
            onChange={(e) => setApkDownloadUrl(e.target.value)}
            placeholder="https://github.com/.../releases/latest/download/awn.apk"
            className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-left text-xs outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-5 py-3 text-sm font-black text-white transition hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          <span>حفظ الإعدادات</span>
        </button>
      </form>

      {/* تغيير كلمة مرور المدير (Supabase Auth) */}
      <form
        onSubmit={handleChangePassword}
        className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-4.5 w-4.5 text-[var(--brand-accent)]" />
          <h3 className="text-sm font-black text-[var(--text-primary)]">
            تغيير كلمة مرور المدير
          </h3>
        </div>
        {pwError && (
          <p className="text-xs font-bold text-[var(--brand-emergency)]">{pwError}</p>
        )}
        {pwMsg && (
          <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{pwMsg}</p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="password"
            dir="ltr"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="كلمة مرور جديدة (8 خانات أو أكثر)"
            className="flex-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-left text-xs font-bold outline-none"
          />
          <button
            type="submit"
            disabled={pwSaving}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
          >
            {pwSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>تحديث كلمة المرور</span>
          </button>
        </div>
      </form>

      {/* إعادة ضبط بيانات المعاينة المحلية */}
      {isDemoMode && (
        <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]">
          <h3 className="text-sm font-black text-[var(--text-primary)]">
            إدارة بيانات المعاينة المحلية
          </h3>
          <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
            يعمل التطبيق حالياً بوضع المعاينة المحلي. يمكنك استعادة البيانات الافتراضية في أي وقت.
          </p>
          <button
            type="button"
            onClick={() => void handleResetDemo()}
            className="mt-3 inline-flex items-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-black text-rose-700 dark:text-rose-300"
          >
            <RotateCcw className="h-4 w-4" />
            <span>إعادة ضبط بيانات المعاينة</span>
          </button>
        </div>
      )}
    </div>
  );
}
