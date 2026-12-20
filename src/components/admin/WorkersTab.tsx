import { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  CreditCard,
  Eye,
  MapPin,
  MessageCircle,
  PauseCircle,
  Search,
  Star,
} from 'lucide-react';
import { getCategoryLabel, SERVICE_CATEGORIES } from '../../data/categories';
import { dataService } from '../../services/dataService';
import type { ServiceCategoryId, Worker, WorkerStatus } from '../../types';
import { buildWhatsAppUrl, formatDisplayPhone } from '../../utils/phone';

interface WorkersTabProps {
  workers: Worker[];
  onRefresh: () => void;
  onPreviewImage: (src: string, title: string) => void;
}

const WORKER_STATUS_META: Record<
  WorkerStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: 'قيد المراجعة',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  verified: {
    label: 'موثق',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  suspended: {
    label: 'موقوف مؤقتاً',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
};

export function WorkersTab({
  workers,
  onRefresh,
  onPreviewImage,
}: WorkersTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [professionFilter, setProfessionFilter] = useState<'all' | ServiceCategoryId>('all');
  const [locationFilter, setLocationFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkerStatus>('all');
  const [notesDrafts, setNotesDrafts] = useState<Record<string, string>>({});

  const filteredWorkers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const locQ = locationFilter.trim().toLowerCase();

    return workers.filter((w) => {
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      if (professionFilter !== 'all' && w.profession !== professionFilter) return false;
      if (locQ && !w.location.toLowerCase().includes(locQ)) return false;
      if (q) {
        const hay = `${w.fullName} ${w.extraSkills || ''} ${w.whatsapp} ${w.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [workers, searchQuery, professionFilter, locationFilter, statusFilter]);

  const handleStatusUpdate = (workerId: string, status: WorkerStatus) => {
    dataService.updateWorkerStatus(workerId, status);
    onRefresh();
  };

  const handleRatingUpdate = (workerId: string, rating: number) => {
    dataService.updateWorker(workerId, { internalRating: rating });
    onRefresh();
  };

  const handleNotesSave = (worker: Worker) => {
    const draft = notesDrafts[worker.id];
    if (draft === undefined) return;
    dataService.updateWorker(worker.id, { internalNotes: draft });
    onRefresh();
  };

  return (
    <div className="space-y-5">
      {/* Search and Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-3 right-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث بالاسم، المهارات، الرقم..."
            className="w-full rounded-xl border border-slate-300 py-2.5 pr-9 pl-3 text-xs font-medium text-[#0F172A] outline-none focus:border-[#0F172A]"
          />
        </div>

        <select
          value={professionFilter}
          onChange={(e) =>
            setProfessionFilter(e.target.value as 'all' | ServiceCategoryId)
          }
          className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-[#0F172A] outline-none focus:border-[#0F172A]"
        >
          <option value="all">كل المهن</option>
          {SERVICE_CATEGORIES.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.label}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          placeholder="فلترة حسب المدينة أو الحي..."
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-medium text-[#0F172A] outline-none focus:border-[#0F172A]"
        />

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | WorkerStatus)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-[#0F172A] outline-none focus:border-[#0F172A]"
        >
          <option value="all">كل الحالات ({workers.length})</option>
          <option value="pending">
            قيد المراجعة ({workers.filter((w) => w.status === 'pending').length})
          </option>
          <option value="verified">
            موثق ({workers.filter((w) => w.status === 'verified').length})
          </option>
          <option value="suspended">
            موقوف ({workers.filter((w) => w.status === 'suspended').length})
          </option>
        </select>
      </div>

      {/* Workers List */}
      {filteredWorkers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm font-semibold text-slate-500">
          لا يوجد عمال مطابقون لخيارات البحث الحالية.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredWorkers.map((worker) => {
            const statusInfo = WORKER_STATUS_META[worker.status];
            const rating = worker.internalRating ?? 0;
            const notesValue = notesDrafts[worker.id] ?? worker.internalNotes ?? '';

            return (
              <div
                key={worker.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-black text-[#0F172A]">
                        {worker.fullName}
                      </h3>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusInfo.badgeClass}`}
                      >
                        {statusInfo.label}
                      </span>
                      <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                        {getCategoryLabel(worker.profession)}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <MapPin className="h-3.5 w-3.5 text-[#F59E0B]" />
                        {worker.location}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Award className="h-3.5 w-3.5 text-[#F59E0B]" />
                        خبرة {worker.experienceYears} سنوات
                      </span>
                      <span dir="ltr" className="font-bold text-[#0F172A]">
                        {formatDisplayPhone(worker.whatsapp)}
                      </span>
                    </div>

                    {worker.extraSkills && (
                      <p className="mt-2 text-xs text-slate-600">
                        <strong className="text-slate-700">مهارات إضافية: </strong>
                        {worker.extraSkills}
                      </p>
                    )}
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    {worker.status !== 'verified' && (
                      <button
                        type="button"
                        onClick={() => handleStatusUpdate(worker.id, 'verified')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>توثيق العامل</span>
                      </button>
                    )}
                    {worker.status !== 'suspended' && (
                      <button
                        type="button"
                        onClick={() => handleStatusUpdate(worker.id, 'suspended')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100"
                      >
                        <PauseCircle className="h-3.5 w-3.5" />
                        <span>إيقاف مؤقت</span>
                      </button>
                    )}
                    <a
                      href={buildWhatsAppUrl(
                        worker.whatsapp,
                        `السلام عليكم معلم ${worker.fullName}، معك إدارة منصة يمن عون.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0F172A] transition hover:bg-slate-50"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                      <span>واتساب</span>
                    </a>
                  </div>
                </div>

                {/* Verification Docs & Portfolio Images */}
                {(worker.idCardImage || worker.portfolioImages.length > 0) && (
                  <div className="mt-4 flex flex-wrap gap-3">
                    {worker.idCardImage && (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewImage(
                            worker.idCardImage!,
                            `البطاقة الشخصية - ${worker.fullName}`
                          )
                        }
                        className="group relative overflow-hidden rounded-xl border border-amber-300 bg-amber-50"
                      >
                        <img
                          src={worker.idCardImage}
                          alt={`بطاقة ${worker.fullName}`}
                          className="h-20 w-32 object-cover"
                        />
                        <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-slate-900/80 py-1 text-[10px] font-bold text-amber-300">
                          <CreditCard className="h-3 w-3" />
                          البطاقة الشخصية
                        </span>
                      </button>
                    )}

                    {worker.portfolioImages.map((imgSrc, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          onPreviewImage(
                            imgSrc,
                            `عمل سابق ${idx + 1} - ${worker.fullName}`
                          )
                        }
                        className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                      >
                        <img
                          src={imgSrc}
                          alt={`عمل ${idx + 1}`}
                          className="h-20 w-28 object-cover transition group-hover:scale-105"
                        />
                        <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-slate-900/75 py-1 text-[10px] font-bold text-white">
                          <Eye className="h-3 w-3" />
                          عمل {idx + 1}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Internal Rating & Notes */}
                <div className="mt-4 grid gap-3 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 md:grid-cols-12 md:items-center">
                  <div className="md:col-span-4">
                    <span className="mb-1 block text-xs font-bold text-slate-600">
                      التقييم الداخلي ({rating} / 5)
                    </span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((starValue) => (
                        <button
                          key={starValue}
                          type="button"
                          onClick={() => handleRatingUpdate(worker.id, starValue)}
                          className="rounded p-1 transition hover:scale-110"
                          aria-label={`تقييم ${starValue} من 5`}
                        >
                          <Star
                            className={`h-5 w-5 ${
                              starValue <= rating
                                ? 'fill-[#F59E0B] text-[#F59E0B]'
                                : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-2 md:col-span-8">
                    <input
                      type="text"
                      value={notesValue}
                      onChange={(e) =>
                        setNotesDrafts((prev) => ({
                          ...prev,
                          [worker.id]: e.target.value,
                        }))
                      }
                      onBlur={() => handleNotesSave(worker)}
                      placeholder="ملاحظات الإدارة الداخلية حول أداء العامل..."
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#0F172A]"
                    />
                    <button
                      type="button"
                      onClick={() => handleNotesSave(worker)}
                      className="rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
                    >
                      حفظ
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
