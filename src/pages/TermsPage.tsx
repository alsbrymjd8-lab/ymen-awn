import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Briefcase,
  Clock,
  Gift,
  MessageCircle,
  Phone,
  Scale,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import {
  DEFAULT_INACTIVITY_NO_RESPONSE_THRESHOLD,
  DEFAULT_LOYALTY_DISCOUNT_CAP,
  DEFAULT_LOYALTY_ORDERS_THRESHOLD,
  MAX_ACTIVE_WORKER_WARNINGS_BEFORE_SUSPEND,
  UNIFIED_SUPPORT_PHONE,
} from '../utils/constants';
import { buildWhatsAppUrl, formatDisplayPhone } from '../utils/phone';

const LAST_UPDATED = 'ديسمبر 2026';

const POLICIES = [
  {
    icon: Ban,
    title: '1. حظر مشاركة أرقام الهواتف والروابط خارج منصة «عون»',
    body: 'يُمنع منعاً باتاً إرسال أرقام الهواتف أو الروابط أو حسابات التواصل (مثل واتساب، تيليجرام، إنستغرام) أو أي عبارات تحايل داخل الدردشة النصية بين العميل ومقدّم الخدمة. أي محاولة مخالفة تُرصد آلياً وتُعرض الحساب للحظر الدائم (إيقاف مقدّم الخدمة أو إضافة رقم العميل للقائمة السوداء).',
    tone: 'border-rose-500/30 bg-rose-500/6',
  },
  {
    icon: ShieldAlert,
    title: '2. الإشراف المباشر وحدود المسؤولية',
    body: 'يبقى الإشراف المباشر على التنفيذ وجودة العمل في موقع العميل مسؤولية العميل أثناء تواجد مقدّم الخدمة. منصة «عون» وسيط تنظيمي لتسهيل التعاقد، ولا تتحمّل تعويض أي تلف أو خسارة تتجاوز قيمة أجر مقدّم الخدمة المتفق عليه في الطلب.',
    tone: 'border-amber-500/30 bg-amber-500/6',
  },
  {
    icon: Scale,
    title: '3. تغيّر حجم العمل والرسوم الإضافية',
    body: 'يُعتمد السعر المرسَل بناءً على الوصف والصور المرفقة في الطلب. إذا تبيّن في الموقع أن حجم العمل أكبر من الوصف المبدئي، فقد تترتب رسوم إضافية، ويجب الاتفاق عليها حصراً عبر فريق «عون» قبل المباشرة بأي عمل إضافي.',
    tone: 'border-[var(--border-soft)] bg-[var(--surface-card)]',
  },
  {
    icon: Wallet,
    title: '4. المحافظ المحلية مجرد وسائل دفع',
    body: 'جميع المحافظ الإلكترونية وشركات الصرافة المحلية (مثل «جيب» وغيرها) هي مجرد وسائل تقنية لاستلام وتحويل المبالغ المالية فقط، وليست شريكة أو ممثِّلة أو مسؤولة عن تشغيل منصة «عون» أو جودة الأعمال المنفّذة.',
    tone: 'border-[var(--border-soft)] bg-[var(--surface-card)]',
  },
  {
    icon: Clock,
    title: '5. سياسة التأخير والإنذارات والإيقاف',
    body: `في حال تأخّر مقدّم الخدمة لأكثر من ساعة واحدة (+1 ساعة) عن الموعد المعتمد دون عذر مسبق وتنسيق مع الفريق، أو مخالفة سياسات المنصة، يحق للإدارة تسجيل إنذار رسمي. الإنذارات دائمة ولا تسقط تلقائياً بل تبقى مسجّلة حتى تحلّها الإدارة يدوياً، وعند بلوغ ${MAX_ACTIVE_WORKER_WARNINGS_BEFORE_SUSPEND} إنذارات نشطة يُوقف الحساب تلقائياً.`,
    tone: 'border-[var(--border-soft)] bg-[var(--surface-card)]',
  },
  {
    icon: AlertTriangle,
    title: '6. سياسة الخمول وعدم الرد',
    body: `لضمان سرعة الاستجابة للعملاء، إذا لم يرد مقدّم الخدمة على ${DEFAULT_INACTIVITY_NO_RESPONSE_THRESHOLD} محاولات تواصل متتالية، يُحوَّل الحساب تلقائياً إلى حالة «خامل (inactive)» ويُستبعد مؤقتاً من الترشيحات حتى يطلب إعادة التفعيل وتوافق الإدارة.`,
    tone: 'border-[var(--border-soft)] bg-[var(--surface-card)]',
  },
  {
    icon: Gift,
    title: '7. برنامج الولاء للعملاء (الطلبات اليومية العادية)',
    body: `بعد إتمام ودفع ${DEFAULT_LOYALTY_ORDERS_THRESHOLD} طلبات يومية عادية مكتملة، يُعفى الطلب الرابع العادي التالي من عمولة «عون» على العميل بحد أقصى ${DEFAULT_LOYALTY_DISCOUNT_CAP.toLocaleString('en-US')} ر.ي. يستثني البرنامج طلبات الطوارئ وطلبات توظيف الشركات (B2B)، ولا يُلغي عمولة مقدّم الخدمة في حسابات «بدون لوحة تحكم».`,
    tone: 'border-emerald-500/30 bg-emerald-500/6',
  },
  {
    icon: Briefcase,
    title: '8. الاسترداد والإلغاء وتوظيف الشركات (B2B)',
    body: 'في الطلبات اليومية: يمكن إلغاء الطلب قبل التحويل دون أي رسوم، وبعد تأكيد الدفع وتحرك مقدّم الخدمة تُخصم أجرة المواصلات عند الإلغاء وفق تقييم الإدارة. أما في طلبات توظيف الشركات (B2B): فلا تُسترد عمولة الوساطة بعد فتح أو تسليم السيرة الذاتية الكاملة (البيان الرقمي وملف PDF وبيانات التواصل) للمرشّح.',
    tone: 'border-indigo-500/30 bg-indigo-500/6',
  },
];

/**
 * صفحة الشروط والسياسات التشغيلية والتحذيرات (/terms).
 * متوافقة مع الوضعين الفاتح والداكن دون أي إشارة لمسارات داخلية.
 */
export function TermsPage() {
  const supportWaUrl = buildWhatsAppUrl(
    UNIFIED_SUPPORT_PHONE,
    'السلام عليكم فريق عون، لدي استفسار بخصوص الشروط والسياسات التشغيلية.'
  );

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

      <section className="space-y-2 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-6 shadow-[var(--shadow-card)] sm:p-8">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
          <Scale className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-black text-[var(--text-primary)] sm:text-2xl">
          الشروط والسياسات التشغيلية والتحذيرات — منصة «عون»
        </h1>
        <p className="text-sm leading-7 text-[var(--text-secondary)]">
          باستخدامك لمنصة «عون» أو تقديم طلب خدمة يومية أو توظيف شركات (B2B) أو التسجيل كمقدّم خدمة، فإنك تقرّ بقراءة وموافقتك على السياسات والشروط التالية.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-3.5">
        {POLICIES.map((item) => {
          const Icon = item.icon;
          return (
            <article
              key={item.title}
              className={`space-y-2 rounded-3xl border p-5 shadow-[var(--shadow-card)] ${item.tone}`}
            >
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                  {item.title}
                </h2>
              </div>
              <p className="text-xs leading-6 text-[var(--text-secondary)] sm:text-[13px]">
                {item.body}
              </p>
            </article>
          );
        })}
      </div>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]">
        <div className="space-y-1">
          <h2 className="text-sm font-black text-[var(--text-primary)]">
            هل لديك استفسار أو بلاغ؟
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            فريق «عون» متاح يومياً من 5:00 صباحاً حتى 10:00 مساءً، والطوارئ 24 ساعة.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            <span>واتساب الدعم</span>
          </a>
        </div>
      </section>

      <div className="text-center text-xs font-bold text-[var(--text-secondary)]">
        راجع أيضاً{' '}
        <Link to="/privacy" className="text-[var(--brand-primary)] underline dark:text-[var(--brand-accent)]">
          سياسة الخصوصية وطلب حذف الحساب
        </Link>
        .
      </div>
    </div>
  );
}
export default TermsPage;
