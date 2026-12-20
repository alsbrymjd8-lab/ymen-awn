import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  CreditCard,
  ImagePlus,
  Lock,
  MapPin,
  Phone,
  Trash2,
  User,
  Wrench,
} from 'lucide-react';
import { getCategoryLabel, SERVICE_CATEGORIES } from '../data/categories';
import { dataService } from '../services/dataService';
import type { ServiceCategoryId, Worker } from '../types';
import { compressImageToBase64 } from '../utils/image';
import { isValidYemeniPhone } from '../utils/phone';

export function RegisterWorkerPage() {
  const [fullName, setFullName] = useState('');
  const [profession, setProfession] = useState<ServiceCategoryId>('painter');
  const [extraSkills, setExtraSkills] = useState('');
  const [experienceYears, setExperienceYears] = useState('3');
  const [location, setLocation] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [idCardImage, setIdCardImage] = useState<string | undefined>(undefined);
  const [portfolioImages, setPortfolioImages] = useState<string[]>([]);

  const [isCompressing, setIsCompressing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [createdWorker, setCreatedWorker] = useState<Worker | null>(null);

  const handleIdCardChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setIsCompressing(true);
    try {
      const compressed = await compressImageToBase64(file, 900, 0.72);
      setIdCardImage(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر قراءة صورة البطاقة');
    } finally {
      setIsCompressing(false);
      e.target.value = '';
    }
  };

  const handlePortfolioChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setErrorMsg('');

    const remainingSlots = 3 - portfolioImages.length;
    if (remainingSlots <= 0) {
      setErrorMsg('يمكنك رفع 3 صور كحد أقصى من أعمالك السابقة');
      return;
    }

    setIsCompressing(true);
    try {
      const filesToProcess = files.slice(0, remainingSlots);
      const compressedList = await Promise.all(
        filesToProcess.map((file) => compressImageToBase64(file, 900, 0.7))
      );
      setPortfolioImages((prev) => [...prev, ...compressedList].slice(0, 3));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر رفع صور الأعمال');
    } finally {
      setIsCompressing(false);
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!fullName.trim()) {
      setErrorMsg('يرجى كتابة الاسم الكامل');
      return;
    }
    if (!location.trim()) {
      setErrorMsg('يرجى تحديد المدينة والحي / المديرية');
      return;
    }
    if (!isValidYemeniPhone(whatsapp)) {
      setErrorMsg('يرجى إدخال رقم واتساب يمني صحيح (9 أرقام يبدأ بـ 77 / 78 / 73 / 71 / 70)');
      return;
    }

    const years = Math.max(0, Number(experienceYears) || 0);
    const worker = dataService.createWorker({
      fullName,
      profession,
      extraSkills,
      experienceYears: years,
      location,
      whatsapp,
      idCardImage,
      portfolioImages,
    });
    setCreatedWorker(worker);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (createdWorker) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>

          <h1 className="mt-4 text-2xl font-black text-[#0F172A]">
            شكراً لانضمامك إلى يمن عون!
          </h1>
          <p className="mt-2 text-sm leading-7 text-slate-600">
            تم تسجيل بياناتك بنجاح وحالة حسابك الآن{' '}
            <span className="font-bold text-amber-700">قيد المراجعة</span>. ستتواصل معك إدارة يمن عون قريباً لتوثيق حسابك والبدء في إرسال طلبات العمل المناسبة لك.
          </p>

          <div className="mt-5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-right text-sm">
            <div className="flex justify-between py-1">
              <span className="text-slate-500">الاسم:</span>
              <span className="font-bold text-[#0F172A]">{createdWorker.fullName}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">المهنة:</span>
              <span className="font-bold text-[#0F172A]">
                {getCategoryLabel(createdWorker.profession)}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">المنطقة:</span>
              <span className="font-bold text-[#0F172A]">{createdWorker.location}</span>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-slate-800"
            >
              <ArrowRight className="h-4 w-4" />
              <span>العودة للرئيسية</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setCreatedWorker(null);
                setFullName('');
                setExtraSkills('');
                setIdCardImage(undefined);
                setPortfolioImages([]);
              }}
              className="flex-1 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-bold text-[#0F172A] transition hover:bg-slate-50"
            >
              تسجيل عامل آخر
            </button>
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
          تسجيل عامل / معلم جديد
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          سجّل مجاناً في دقيقتين لتصلك طلبات العملاء في منطقتك مباشرة عبر الواتساب.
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

        {/* Full Name */}
        <div>
          <label
            htmlFor="worker-name"
            className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
          >
            <User className="h-4 w-4 text-[#F59E0B]" />
            <span>الاسم الكامل</span>
          </label>
          <input
            id="worker-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="مثال: عبدالله يحيى المعمري"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#0F172A] focus:ring-2 focus:ring-amber-400/40"
            required
          />
        </div>

        {/* Profession + Experience */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="worker-profession"
              className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
            >
              <Wrench className="h-4 w-4 text-[#F59E0B]" />
              <span>المهنة الرئيسية</span>
            </label>
            <select
              id="worker-profession"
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

          <div>
            <label
              htmlFor="worker-exp"
              className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
            >
              <Award className="h-4 w-4 text-[#F59E0B]" />
              <span>سنوات الخبرة</span>
            </label>
            <input
              id="worker-exp"
              type="number"
              min={0}
              max={60}
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-[#0F172A] outline-none transition focus:border-[#0F172A] focus:ring-2 focus:ring-amber-400/40"
              required
            />
          </div>
        </div>

        {/* Extra Skills */}
        <div>
          <label
            htmlFor="worker-skills"
            className="mb-1.5 block text-sm font-bold text-[#0F172A]"
          >
            مهارات إضافية <span className="text-xs font-normal text-slate-500">(اختياري)</span>
          </label>
          <input
            id="worker-skills"
            type="text"
            value={extraSkills}
            onChange={(e) => setExtraSkills(e.target.value)}
            placeholder="مثلاً: معجون إيطالي، ديكور جبس، تركيب بورسلين"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#0F172A] focus:ring-2 focus:ring-amber-400/40"
          />
        </div>

        {/* Location & WhatsApp */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="worker-location"
              className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
            >
              <MapPin className="h-4 w-4 text-[#F59E0B]" />
              <span>المدينة والحي / المديرية</span>
            </label>
            <input
              id="worker-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="مثال: صنعاء - السبعين"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#0F172A] focus:ring-2 focus:ring-amber-400/40"
              required
            />
          </div>

          <div>
            <label
              htmlFor="worker-phone"
              className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
            >
              <Phone className="h-4 w-4 text-[#F59E0B]" />
              <span>رقم الواتساب</span>
            </label>
            <input
              id="worker-phone"
              type="tel"
              inputMode="tel"
              dir="ltr"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="77XXXXXXX"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-left text-sm font-semibold text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#0F172A] focus:ring-2 focus:ring-amber-400/40"
              required
            />
          </div>
        </div>

        {/* ID Card Image */}
        <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                <CreditCard className="h-4 w-4 text-[#F59E0B]" />
                <span>صورة البطاقة الشخصية</span>
                <span className="text-xs font-normal text-slate-500">(اختياري)</span>
              </span>
              <p className="mt-1 flex items-center gap-1 text-xs font-medium text-slate-600">
                <Lock className="h-3.5 w-3.5 text-emerald-600" />
                <span>تُحفظ للتحقق الإداري فقط ولا تظهر للعامة</span>
              </p>
            </div>
          </div>

          <div className="mt-3">
            {idCardImage ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-2.5">
                <img
                  src={idCardImage}
                  alt="صورة البطاقة الشخصية"
                  className="h-16 w-24 rounded-lg object-cover"
                />
                <button
                  type="button"
                  onClick={() => setIdCardImage(undefined)}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>إزالة</span>
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white px-4 py-4 text-xs font-bold text-slate-700 transition hover:border-[#F59E0B]">
                <ImagePlus className="h-5 w-5 text-slate-400" />
                <span>اضغط لإرفاق صورة البطاقة الشخصية</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleIdCardChange}
                  className="hidden"
                  disabled={isCompressing}
                />
              </label>
            )}
          </div>
        </div>

        {/* Portfolio Images (up to 3) */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold text-[#0F172A]">
              صور من أعمالك السابقة{' '}
              <span className="text-xs font-normal text-slate-500">
                (اختياري - حتى 3 صور)
              </span>
            </span>
            <span className="text-xs font-bold text-slate-500">
              {portfolioImages.length} / 3
            </span>
          </div>

          {portfolioImages.length > 0 && (
            <div className="mb-3 grid grid-cols-3 gap-2.5">
              {portfolioImages.map((imgSrc, index) => (
                <div
                  key={index}
                  className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                >
                  <img
                    src={imgSrc}
                    alt={`عمل سابق ${index + 1}`}
                    className="h-24 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPortfolioImages((prev) => prev.filter((_, i) => i !== index))
                    }
                    className="absolute top-1.5 left-1.5 rounded-lg bg-slate-900/80 p-1.5 text-white transition hover:bg-red-600"
                    aria-label="حذف الصورة"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {portfolioImages.length < 3 && (
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-[#F8FAFC] px-4 py-5 text-center transition hover:border-[#F59E0B] hover:bg-amber-50/40">
              <ImagePlus className="h-6 w-6 text-slate-400" />
              <span className="mt-1.5 text-xs font-bold text-slate-700">
                {isCompressing
                  ? 'جاري ضغط الصور...'
                  : `إضافة صور أعمال (${3 - portfolioImages.length} متبقية)`}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handlePortfolioChange}
                className="hidden"
                disabled={isCompressing}
              />
            </label>
          )}
        </div>

        <button
          type="submit"
          disabled={isCompressing}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-6 py-4 text-base font-black text-[#0F172A] shadow-md transition hover:bg-amber-400 active:scale-[0.99] disabled:opacity-60"
        >
          <span>إرسال طلب الانضمام</span>
        </button>
      </form>
    </div>
  );
}
