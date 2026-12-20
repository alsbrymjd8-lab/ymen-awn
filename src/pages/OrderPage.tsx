import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ImagePlus,
  MapPin,
  MessageCircle,
  Phone,
  Trash2,
  User,
  Wrench,
} from 'lucide-react';
import { getCategoryLabel, SERVICE_CATEGORIES } from '../data/categories';
import { dataService } from '../services/dataService';
import type { PreferredTime, ServiceCategoryId, ServiceOrder } from '../types';
import { compressImageToBase64 } from '../utils/image';
import { buildWhatsAppUrl, formatDisplayPhone, isValidYemeniPhone } from '../utils/phone';

const PREFERRED_TIMES: PreferredTime[] = ['اليوم', 'غداً', 'خلال هذا الأسبوع'];

function isValidCategory(value: string | null): value is ServiceCategoryId {
  return SERVICE_CATEGORIES.some((cat) => cat.id === value);
}

export function OrderPage() {
  const [searchParams] = useSearchParams();
  const initialCategoryParam = searchParams.get('category');
  const [trackedCategoryParam, setTrackedCategoryParam] = useState(initialCategoryParam);

  const [profession, setProfession] = useState<ServiceCategoryId>(() =>
    isValidCategory(initialCategoryParam) ? initialCategoryParam : 'painter'
  );
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState<string | undefined>(undefined);
  const [preferredTime, setPreferredTime] = useState<PreferredTime>('اليوم');
  const [customerName, setCustomerName] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');

  const [isCompressing, setIsCompressing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedOrder, setSubmittedOrder] = useState<ServiceOrder | null>(null);

  if (initialCategoryParam !== trackedCategoryParam) {
    setTrackedCategoryParam(initialCategoryParam);
    if (isValidCategory(initialCategoryParam)) {
      setProfession(initialCategoryParam);
    }
  }

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setIsCompressing(true);
    try {
      const compressed = await compressImageToBase64(file, 900, 0.72);
      setImage(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحميل الصورة');
    } finally {
      setIsCompressing(false);
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!location.trim()) {
      setErrorMsg('يرجى كتابة المدينة والمديرية أو الحي');
      return;
    }
    if (!description.trim()) {
      setErrorMsg('يرجى كتابة وصف مختصر للعمل المطلوب');
      return;
    }
    if (!customerName.trim()) {
      setErrorMsg('يرجى كتابة اسمك الكريم');
      return;
    }
    if (!isValidYemeniPhone(customerWhatsapp)) {
      setErrorMsg('يرجى إدخال رقم واتساب يمني صحيح (9 أرقام يبدأ بـ 77 أو 78 أو 73 أو 71 أو 70)');
      return;
    }

    const created = dataService.createOrder({
      profession,
      location,
      description,
      image,
      preferredTime,
      customerName,
      customerWhatsapp,
    });
    setSubmittedOrder(created);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (submittedOrder) {
    const settings = dataService.getSettings();
    const whatsappMessage = [
      `السلام عليكم إدارة يمن عون، أرسلت طلباً جديداً برقم: ${submittedOrder.id}`,
      `المهنة المطلوبة: ${getCategoryLabel(submittedOrder.profession)}`,
      `الموقع: ${submittedOrder.location}`,
      `الموعد المفضل: ${submittedOrder.preferredTime}`,
      `الاسم: ${submittedOrder.customerName}`,
      `الوصف: ${submittedOrder.description}`,
    ].join('\n');

    const adminWaUrl = buildWhatsAppUrl(settings.adminWhatsapp, whatsappMessage);

    return (
      <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>

          <h1 className="mt-4 text-2xl font-black text-[#0F172A]">
            تم استلام طلبك بنجاح!
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            ستقوم إدارة يمن عون بمراجعة طلبك والتواصل معك عبر الواتساب لترشيح أفضل معلم مناسب في منطقتك.
          </p>

          <div className="mt-5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-right">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <span className="text-xs font-bold text-slate-500">رقم الطلب</span>
              <span
                dir="ltr"
                className="rounded-lg bg-[#0F172A] px-3 py-1 text-sm font-extrabold text-[#F59E0B]"
              >
                {submittedOrder.id}
              </span>
            </div>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">الخدمة:</dt>
                <dd className="font-bold text-[#0F172A]">
                  {getCategoryLabel(submittedOrder.profession)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">الموقع:</dt>
                <dd className="font-bold text-[#0F172A]">{submittedOrder.location}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">الموعد المفضل:</dt>
                <dd className="font-bold text-[#0F172A]">{submittedOrder.preferredTime}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">رقم التواصل:</dt>
                <dd dir="ltr" className="font-bold text-[#0F172A]">
                  {formatDisplayPhone(submittedOrder.customerWhatsapp)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 flex flex-col gap-3">
            <a
              href={adminWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <MessageCircle className="h-5 w-5" />
              <span>تواصل سريع مع إدارة يمن عون عبر واتساب</span>
            </a>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setSubmittedOrder(null);
                  setDescription('');
                  setImage(undefined);
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-[#0F172A] transition hover:bg-slate-50"
              >
                طلب خدمة أخرى
              </button>
              <Link
                to="/"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-800"
              >
                <ArrowRight className="h-4 w-4" />
                <span>الرئيسية</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 transition hover:text-[#0F172A]"
        >
          <ArrowRight className="h-4 w-4" />
          <span>العودة للرئيسية</span>
        </Link>
        <h1 className="mt-3 text-2xl font-black text-[#0F172A] sm:text-3xl">
          طلب خدمة جديدة
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          املأ البيانات التالية بسرعة وبدون تسجيل حساب، وسنتولى ترشيح العامل المناسب لك.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7"
      >
        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {errorMsg}
          </div>
        )}

        {/* Profession */}
        <div>
          <label
            htmlFor="order-profession"
            className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
          >
            <Wrench className="h-4 w-4 text-[#F59E0B]" />
            <span>المهنة المطلوبة</span>
          </label>
          <select
            id="order-profession"
            value={profession}
            onChange={(e) => setProfession(e.target.value as ServiceCategoryId)}
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-[#0F172A] outline-none transition focus:border-[#0F172A] focus:ring-2 focus:ring-amber-400/40"
          >
            {SERVICE_CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        {/* Location */}
        <div>
          <label
            htmlFor="order-location"
            className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
          >
            <MapPin className="h-4 w-4 text-[#F59E0B]" />
            <span>المدينة والمديرية / الحي</span>
          </label>
          <input
            id="order-location"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="مثال: صنعاء - حدة / شارع الستين، أو عدن - المنصورة"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#0F172A] focus:ring-2 focus:ring-amber-400/40"
            required
          />
        </div>

        {/* Description */}
        <div>
          <label
            htmlFor="order-description"
            className="mb-1.5 block text-sm font-bold text-[#0F172A]"
          >
            وصف مختصر للعمل المطلوب
          </label>
          <textarea
            id="order-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="مثلاً: دهان غرفتين وصالة، أو إخراج مخلفات بناء من الدور الثاني..."
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#0F172A] focus:ring-2 focus:ring-amber-400/40"
            required
          />
        </div>

        {/* Optional Image */}
        <div>
          <span className="mb-1.5 block text-sm font-bold text-[#0F172A]">
            صورة للمكان أو العمل <span className="text-xs font-normal text-slate-500">(اختياري)</span>
          </span>

          {image ? (
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-2">
              <img
                src={image}
                alt="معاينة الصورة المرفقة"
                className="max-h-56 w-full rounded-xl object-cover"
              />
              <button
                type="button"
                onClick={() => setImage(undefined)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>حذف الصورة</span>
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-[#F8FAFC] px-4 py-6 text-center transition hover:border-[#F59E0B] hover:bg-amber-50/40">
              <ImagePlus className="h-7 w-7 text-slate-400" />
              <span className="mt-2 text-xs font-bold text-slate-700">
                {isCompressing ? 'جاري ضغط الصورة...' : 'اضغط لرفع صورة توضيحية (تُضغط تلقائياً)'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="hidden"
                disabled={isCompressing}
              />
            </label>
          )}
        </div>

        {/* Preferred Time */}
        <div>
          <span className="mb-2 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
            <CalendarClock className="h-4 w-4 text-[#F59E0B]" />
            <span>الموعد المفضل</span>
          </span>
          <div className="grid grid-cols-3 gap-2.5">
            {PREFERRED_TIMES.map((timeOption) => {
              const active = preferredTime === timeOption;
              return (
                <button
                  key={timeOption}
                  type="button"
                  onClick={() => setPreferredTime(timeOption)}
                  className={`rounded-xl border px-3 py-3 text-xs font-extrabold transition sm:text-sm ${
                    active
                      ? 'border-[#0F172A] bg-[#0F172A] text-[#F59E0B] shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {timeOption}
                </button>
              );
            })}
          </div>
        </div>

        {/* Customer Info */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="order-customer-name"
              className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
            >
              <User className="h-4 w-4 text-[#F59E0B]" />
              <span>اسم العميل</span>
            </label>
            <input
              id="order-customer-name"
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="الاسم الثلاثي أو الكنية"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#0F172A] focus:ring-2 focus:ring-amber-400/40"
              required
            />
          </div>

          <div>
            <label
              htmlFor="order-customer-phone"
              className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
            >
              <Phone className="h-4 w-4 text-[#F59E0B]" />
              <span>رقم الواتساب</span>
            </label>
            <input
              id="order-customer-phone"
              type="tel"
              inputMode="tel"
              dir="ltr"
              value={customerWhatsapp}
              onChange={(e) => setCustomerWhatsapp(e.target.value)}
              placeholder="77XXXXXXX"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-left text-sm font-semibold text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#0F172A] focus:ring-2 focus:ring-amber-400/40"
              required
            />
            <p className="mt-1 text-[11px] text-slate-500">
              رقم يمني يبدأ بـ 77 / 78 / 73 / 71 / 70
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={isCompressing}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-6 py-4 text-base font-black text-[#0F172A] shadow-md transition hover:bg-amber-400 active:scale-[0.99] disabled:opacity-60"
        >
          <span>إرسال الطلب الآن</span>
        </button>
      </form>
    </div>
  );
}
