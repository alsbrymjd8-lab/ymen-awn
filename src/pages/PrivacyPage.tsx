import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  MessageCircle,
  Phone,
  ShieldCheck,
  UserX,
} from 'lucide-react';
import { dataAdapter } from '../services/dataService';
import type { AccountDeletionRequesterType, SubmitAccountDeletionResult } from '../types';
import { UNIFIED_SUPPORT_PHONE } from '../utils/constants';
import { buildWhatsAppUrl, formatDisplayPhone, isValidYemeniPhone } from '../utils/phone';

const LAST_UPDATED = 'ديسمبر 2026';

/**
 * صفحة سياسة الخصوصية وطلب حذف الحساب والبيانات (/privacy).
 * متوافقة مع متطلبات متجر Google Play ولا تتضمن أي إشارة لمسارات داخلية.
 */
export function PrivacyPage() {
  const [requesterType, setRequesterType] = useState<AccountDeletionRequesterType>('web_visitor');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<SubmitAccountDeletionResult | null>(null);

  const supportWaUrl = buildWhatsAppUrl(
    UNIFIED_SUPPORT_PHONE,
    'السلام عليكم فريق عون، لدي استفسار بخصوص سياسة الخصوصية أو بياناتي الشخصية.'
  );

  const handleSubmitDeletion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setResult(null);

    if (fullName.trim().length < 2) {
      setErrorMsg('يرجى إدخال الاسم الكامل.');
      return;
    }
    if (!isValidYemeniPhone(phone)) {
      setErrorMsg('يرجى إدخال رقم هاتف يمني صحيح (مثال: 774347612).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await dataAdapter.submitAccountDeletionRequest({
        requester_type: requesterType,
        full_name: fullName.trim(),
        phone: phone.trim(),
        reason: reason.trim() || null,
      });
      setResult(res);
      setFullName('');
      setPhone('');
      setReason('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر إرسال طلب حذف الحساب حالياً.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-black text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/40"
        >
          <ArrowRight className="h-4 w-4" />
          <span>العودة للرئيسية</span>
        </Link>
        <span className="rounded-full bg-[var(--brand-primary-soft)] px-3 py-1 text-[11px] font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
          آخر تحديث: {LAST_UPDATED}
        </span>
      </div>

      {/* العنوان الرئيسي */}
      <section className="space-y-2 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-6 shadow-[var(--shadow-card)] sm:p-8">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-black text-[var(--text-primary)] sm:text-2xl">
          سياسة الخصوصية وحذف الحساب — منصة «عون»
        </h1>
        <p className="text-sm leading-7 text-[var(--text-secondary)]">
          نلتزم في منصة «عون» بحماية خصوصية جميع المستخدمين (العملاء، الشركات، الحرفيين، والموظفين الرسميين). توضّح هذه السياسة البيانات التي نجمعها، وكيفية حمايتها وتخزينها، وآلية طلب حذف الحساب والبيانات.
        </p>
      </section>

      {/* البيانات التي نجمعها */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <article className="space-y-2.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]">
          <h2 className="text-base font-black text-[var(--text-primary)]">
            بيانات العميل / الشركة
          </h2>
          <ul className="list-inside list-disc space-y-1.5 text-xs leading-6 text-[var(--text-secondary)]">
            <li>الاسم الكامل ورقم الهاتف للتواصل وتنسيق الطلب.</li>
            <li>المحافظة والمديرية والعنوان التقريبي وتفاصيل الخدمة أو الوظيفة المطلوبة.</li>
            <li>موقع GPS (اختياري فقط إذا قام العميل بتحديده، ولا يُشارك إلا بعد تأكيد الدفع وموافقة الفريق).</li>
            <li>صور وصف المشكلة وسندات الدفع للتحقق المالي فقط.</li>
            <li>في طلبات الشركات (B2B): اسم الشركة، مسؤول التواصل، ومواصفات الوظيفة.</li>
          </ul>
        </article>

        <article className="space-y-2.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]">
          <h2 className="text-base font-black text-[var(--text-primary)]">
            بيانات مقدّم الخدمة / الموظف الرسمي
          </h2>
          <ul className="list-inside list-disc space-y-1.5 text-xs leading-6 text-[var(--text-secondary)]">
            <li>الاسم الكامل، الجنس، رقم الهاتف، وأرقام بديلة للطوارئ، ومكان السكن.</li>
            <li>المهن والمهارات، سنوات الخبرة، النبذة المهنية، وصور الأعمال أو نماذج PDF.</li>
            <li>وثائق التحقق من الهوية (البطاقة الشخصية أو الجواز) لأغراض التوثيق والأمان فقط.</li>
            <li>للموظف الرسمي (B2B): المؤهل العلمي، السيرة الذاتية (PDF)، والشهادات الداعمة.</li>
          </ul>
        </article>
      </section>

      {/* غرض الاستخدام والحماية */}
      <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-center gap-2">
          <Lock className="h-5 w-5 text-[var(--brand-accent)]" />
          <h2 className="text-base font-black text-[var(--text-primary)]">
            غرض الاستخدام وحماية الملفات وعدم بيع البيانات
          </h2>
        </div>
        <ul className="space-y-2 text-xs leading-6 text-[var(--text-secondary)]">
          <li>
            <strong className="text-[var(--text-primary)]">غرض الاستخدام:</strong>{' '}
            تُستخدم البيانات حصراً لتشغيل الوساطة، ربط الطلبات بمقدّمي الخدمة المعتمدين، التحقق من المدفوعات، مكافحة الاحتيال، والتواصل التشغيلي.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">التخزين الآمن والروابط المؤقتة:</strong>{' '}
            تُحفظ جميع الوثائق الشخصية، صور الهويات، السير الذاتية، الشهادات، وصور الطلبات وسندات الدفع داخل حاويات تخزين خاصة غير عامة، ولا يُسمح بالوصول إليها إلا عبر روابط موقّتة ومحدودة الصلاحية (Signed URLs) للمخولين فقط.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">عدم بيع البيانات:</strong>{' '}
            لا تقوم منصة «عون» ببيع أو تأجير أو المتاجرة بالبيانات الشخصية أو الوثائق لأي طرف ثالث أو شركة إعلانية تحت أي ظرف.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">المشاركة المحدودة بالضرورة:</strong>{' '}
            لا يرى العميل سوى الاسم الأول والمنطقة العامة للحرفي، ولا تُكشف بيانات السيرة الذاتية الكاملة للشركة (B2B) إلا بعد تأكيد الدفع المعتمد.
          </li>
        </ul>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <a
            href={`tel:${UNIFIED_SUPPORT_PHONE}`}
            dir="ltr"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-black text-[var(--text-primary)]"
          >
            <Phone className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
            <span>{formatDisplayPhone(UNIFIED_SUPPORT_PHONE)}</span>
          </a>
          <a
            href={supportWaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-black text-white hover:bg-emerald-700"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>التواصل مع فريق الخصوصية عبر واتساب</span>
          </a>
        </div>
      </section>

      {/* نموذج طلب حذف الحساب والبيانات (مطلوب لمتجر Google Play) */}
      <section
        id="delete-account"
        className="space-y-4 rounded-3xl border-2 border-rose-500/30 bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)] sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-700 dark:text-rose-300">
            <UserX className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-black text-[var(--text-primary)]">
              طلب حذف الحساب والبيانات الشخصية
            </h2>
            <p className="mt-1 text-xs leading-6 text-[var(--text-secondary)]">
              يمكنك إرسال طلب رسمي لحذف حسابك وبياناتك من منصة «عون». يقوم فريقنا بالتحقق من الهوية، وتصفية أي طلبات مفتوحة أو مستحقات مالية معلّقة أولاً، ثم حذف البيانات الشخصية والوثائق مع الاحتفاظ بالحد الأدنى المحاسبي الضروري قانونياً فقط.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-4 py-2.5 text-xs font-bold text-[var(--brand-emergency)]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {result && (
          <div
            role="status"
            className="space-y-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-xs text-emerald-800 dark:text-emerald-200"
          >
            <div className="flex items-center gap-2 font-black">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>تم استلام طلب حذف الحساب بنجاح (حالة الطلب: قيد الانتظار).</span>
            </div>
            <p className="leading-5">
              سيتواصل معك فريق عون عبر الرقم الذي أدخلته للتحقق وإتمام الإجراءات.
            </p>
            {(result.has_open_orders_snapshot || result.has_unpaid_balance_snapshot) && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-2 font-bold text-amber-800 dark:text-amber-200">
                ملاحظة تلقائية:
                {result.has_open_orders_snapshot ? ' توجد طلبات مفتوحة مرتبطة بهذا الرقم.' : ''}
                {result.has_unpaid_balance_snapshot ? ' توجد مستحقات مالية معلّقة يجب تصفيتها أولاً.' : ''}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmitDeletion} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                صفة صاحب الطلب
              </label>
              <select
                value={requesterType}
                onChange={(e) => setRequesterType(e.target.value as AccountDeletionRequesterType)}
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2.5 text-xs font-bold outline-none"
              >
                <option value="web_visitor">عميل / زائر ويب</option>
                <option value="worker">مقدّم خدمة / موظف مسجّل</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                الاسم الكامل
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="الاسم كما هو مسجّل"
                required
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs font-bold outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                رقم الهاتف المرتبط بالحساب
              </label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="774347612"
                required
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs font-bold outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
              سبب الطلب (اختياري)
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="يمكنك ذكر سبب طلب الحذف أو أي ملاحظة إضافية..."
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-xs font-black text-white transition hover:bg-rose-700 disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserX className="h-4 w-4" />
            )}
            <span>إرسال طلب حذف الحساب</span>
          </button>
        </form>
      </section>

      <div className="text-center text-xs font-bold text-[var(--text-secondary)]">
        يمكنك أيضاً الاطلاع على{' '}
        <Link to="/terms" className="text-[var(--brand-primary)] underline dark:text-[var(--brand-accent)]">
          الشروط والسياسات التشغيلية
        </Link>
        .
      </div>
    </div>
  );
}
export default PrivacyPage;
