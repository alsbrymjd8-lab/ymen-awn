import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Coins,
  Eye,
  MapPin,
  MessageCircle,
  Send,
  UserCheck,
} from 'lucide-react';
import { getCategoryLabel } from '../../data/categories';
import { dataService } from '../../services/dataService';
import type { OrderStatus, ServiceOrder, Worker } from '../../types';
import { buildWhatsAppUrl, formatDisplayPhone } from '../../utils/phone';

interface OrdersTabProps {
  orders: ServiceOrder[];
  workers: Worker[];
  adminWhatsapp: string;
  onRefresh: () => void;
  onPreviewImage: (src: string, title: string) => void;
}

const STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string }
> = {
  new: {
    label: 'جديد',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  assigned: {
    label: 'تم التعيين',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  completed: {
    label: 'مكتمل',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  cancelled: {
    label: 'ملغي',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
};

export function OrdersTab({
  orders,
  workers,
  adminWhatsapp,
  onRefresh,
  onPreviewImage,
}: OrdersTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [commissionDrafts, setCommissionDrafts] = useState<Record<string, string>>({});

  const verifiedWorkers = useMemo(
    () => workers.filter((w) => w.status === 'verified'),
    [workers]
  );

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'all') return orders;
    return orders.filter((order) => order.status === statusFilter);
  }, [orders, statusFilter]);

  const counts = useMemo(() => {
    return {
      all: orders.length,
      new: orders.filter((o) => o.status === 'new').length,
      assigned: orders.filter((o) => o.status === 'assigned').length,
      completed: orders.filter((o) => o.status === 'completed').length,
      cancelled: orders.filter((o) => o.status === 'cancelled').length,
    };
  }, [orders]);

  const handleAssignWorker = (orderId: string, workerId: string) => {
    dataService.assignWorkerToOrder(orderId, workerId);
    onRefresh();
  };

  const handleStatusChange = (orderId: string, status: OrderStatus) => {
    dataService.updateOrderStatus(orderId, status);
    onRefresh();
  };

  const handleCommissionSave = (order: ServiceOrder) => {
    const raw = commissionDrafts[order.id];
    const parsed = raw !== undefined ? Number(raw) : order.commissionAmount ?? 0;
    const amount = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    dataService.updateOrder(order.id, { commissionAmount: amount });
    onRefresh();
  };

  const handleToggleCommissionPaid = (order: ServiceOrder) => {
    dataService.updateOrder(order.id, { commissionPaid: !order.commissionPaid });
    onRefresh();
  };

  const buildWorkerWhatsAppUrl = (order: ServiceOrder, worker: Worker) => {
    const msg = [
      `مرحباً معلم ${worker.fullName}، لديك طلب شغل جديد من منصة *يمن عون* (${order.id}):`,
      `• نوع الخدمة: ${getCategoryLabel(order.profession)}`,
      `• الحي / الموقع: ${order.location}`,
      `• وصف العمل: ${order.description}`,
      `• الموعد المفضل: ${order.preferredTime}`,
      `• ملاحظة: يرجى التواصل مع إدارة يمن عون (${formatDisplayPhone(adminWhatsapp)}) لتأكيد استلام الطلب وتفاصيل التنسيق قبل التوجه.`,
    ].join('\n');
    return buildWhatsAppUrl(worker.whatsapp, msg);
  };

  const buildCustomerWhatsAppUrl = (order: ServiceOrder, assignedWorker?: Worker) => {
    let msg = '';
    if (order.status === 'completed') {
      msg = `السلام عليكم أستاذ ${order.customerName}، نأمل أن تكون خدمة (${getCategoryLabel(order.profession)}) للطلب ${order.id} قد تمت على أكمل وجه. يسعدنا تقييمك لمستوى المعلم وجودة الشغل عبر منصة يمن عون!`;
    } else if (assignedWorker) {
      msg = `السلام عليكم أستاذ ${order.customerName}، بخصوص طلبكم رقم ${order.id} (${getCategoryLabel(order.profession)}) في ${order.location}: تم ترشيح وتعيين المعلم *${assignedWorker.fullName}* وسيكون الموعد المقترح (${order.preferredTime}). نؤكد معكم تفاصيل الحضور عبر هذه المحادثة.`;
    } else {
      msg = `السلام عليكم أستاذ ${order.customerName}، تواصلنا معك من إدارة منصة *يمن عون* بخصوص طلبك رقم ${order.id} (${getCategoryLabel(order.profession)} في ${order.location}) لتأكيد التفاصيل وترشيح المعلم المناسب.`;
    }
    return buildWhatsAppUrl(order.customerWhatsapp, msg);
  };

  const filterButtons: Array<{ key: 'all' | OrderStatus; label: string }> = [
    { key: 'all', label: `الكل (${counts.all})` },
    { key: 'new', label: `جديد (${counts.new})` },
    { key: 'assigned', label: `معيّن (${counts.assigned})` },
    { key: 'completed', label: `مكتمل (${counts.completed})` },
    { key: 'cancelled', label: `ملغي (${counts.cancelled})` },
  ];

  return (
    <div className="space-y-5">
      {/* Status Filters */}
      <div className="flex flex-wrap gap-2">
        {filterButtons.map((btn) => {
          const active = statusFilter === btn.key;
          return (
            <button
              key={btn.key}
              type="button"
              onClick={() => setStatusFilter(btn.key)}
              className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                active
                  ? 'bg-[#0F172A] text-[#F59E0B] shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm font-semibold text-slate-500">
          لا توجد طلبات مطابقة لهذا الفلتر حالياً.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const matchingWorkers = verifiedWorkers.filter(
              (w) => w.profession === order.profession
            );
            const otherVerifiedWorkers = verifiedWorkers.filter(
              (w) => w.profession !== order.profession
            );
            const assignedWorker = workers.find((w) => w.id === order.assignedWorkerId);
            const statusInfo = STATUS_META[order.status];
            const commissionValue =
              commissionDrafts[order.id] ??
              (order.commissionAmount !== undefined ? String(order.commissionAmount) : '');

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
              >
                {/* Header row */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        dir="ltr"
                        className="rounded-lg bg-[#0F172A] px-2.5 py-1 text-xs font-extrabold text-[#F59E0B]"
                      >
                        {order.id}
                      </span>
                      <h3 className="text-base font-black text-[#0F172A]">
                        {getCategoryLabel(order.profession)}
                      </h3>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusInfo.badgeClass}`}
                      >
                        {statusInfo.label}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <MapPin className="h-3.5 w-3.5 text-[#F59E0B]" />
                        {order.location}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <CalendarClock className="h-3.5 w-3.5 text-[#F59E0B]" />
                        {order.preferredTime}
                      </span>
                      <span className="text-slate-400">
                        {new Date(order.createdAt).toLocaleDateString('ar-YE', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>

                  {/* Order Status Select */}
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={`status-${order.id}`}
                      className="text-xs font-bold text-slate-500"
                    >
                      الحالة:
                    </label>
                    <select
                      id={`status-${order.id}`}
                      value={order.status}
                      onChange={(e) =>
                        handleStatusChange(order.id, e.target.value as OrderStatus)
                      }
                      className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#0F172A] outline-none focus:border-[#0F172A]"
                    >
                      <option value="new">جديد</option>
                      <option value="assigned">تم التعيين</option>
                      <option value="completed">مكتمل</option>
                      <option value="cancelled">ملغي</option>
                    </select>
                  </div>
                </div>

                {/* Body: Description + Image + Customer */}
                <div className="mt-4 grid gap-4 md:grid-cols-3">
                  <div className="space-y-2 md:col-span-2">
                    <p className="text-sm leading-6 text-slate-700">
                      <span className="font-bold text-[#0F172A]">وصف العمل: </span>
                      {order.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl bg-[#F8FAFC] px-3.5 py-2.5 text-xs">
                      <span>
                        <strong className="text-slate-500">العميل: </strong>
                        <span className="font-bold text-[#0F172A]">{order.customerName}</span>
                      </span>
                      <span>
                        <strong className="text-slate-500">واتساب العميل: </strong>
                        <span dir="ltr" className="font-bold text-[#0F172A]">
                          {formatDisplayPhone(order.customerWhatsapp)}
                        </span>
                      </span>
                    </div>
                  </div>

                  {order.image && (
                    <div className="flex flex-col items-start md:items-end">
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewImage(order.image!, `صورة طلب ${order.id}`)
                        }
                        className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                      >
                        <img
                          src={order.image}
                          alt={`مرفق طلب ${order.id}`}
                          className="h-24 w-36 object-cover transition group-hover:scale-105"
                        />
                        <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-slate-900/75 py-1 text-[10px] font-bold text-white">
                          <Eye className="h-3 w-3" />
                          معاينة الصورة
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Worker Assignment & WhatsApp Actions */}
                <div className="mt-4 grid gap-3 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 lg:grid-cols-12 lg:items-end">
                  <div className="lg:col-span-5">
                    <label
                      htmlFor={`assign-${order.id}`}
                      className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#0F172A]"
                    >
                      <UserCheck className="h-3.5 w-3.5 text-[#F59E0B]" />
                      <span>تعيين عامل موثق ({getCategoryLabel(order.profession)})</span>
                    </label>
                    <select
                      id={`assign-${order.id}`}
                      value={order.assignedWorkerId || ''}
                      onChange={(e) => handleAssignWorker(order.id, e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-[#0F172A] outline-none focus:border-[#0F172A]"
                    >
                      <option value="">— اختر عاملاً موثقاً —</option>
                      {matchingWorkers.length > 0 && (
                        <optgroup label={`موثقون في نفس المهنة (${matchingWorkers.length})`}>
                          {matchingWorkers.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.fullName} — {w.location}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {otherVerifiedWorkers.length > 0 && (
                        <optgroup label="موثقون من مهن أخرى">
                          {otherVerifiedWorkers.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.fullName} ({getCategoryLabel(w.profession)}) — {w.location}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>

                  <div className="flex flex-wrap gap-2 lg:col-span-7">
                    {assignedWorker ? (
                      <a
                        href={buildWorkerWhatsAppUrl(order, assignedWorker)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2.5 text-xs font-extrabold text-[#F59E0B] transition hover:bg-slate-800"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>إرسال الطلب للعامل عبر واتساب</span>
                      </a>
                    ) : (
                      <span className="inline-flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2.5 text-center text-xs font-semibold text-slate-400">
                        اختر عاملاً لتفعيل زر الإرسال عبر واتساب
                      </span>
                    )}

                    <a
                      href={buildCustomerWhatsAppUrl(order, assignedWorker)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-extrabold text-white transition hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>التواصل مع العميل عبر واتساب</span>
                    </a>
                  </div>
                </div>

                {/* Commission row */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600">
                      <Coins className="h-4 w-4 text-[#F59E0B]" />
                      العمولة (ريال يمني):
                    </span>
                    <input
                      type="number"
                      min={0}
                      placeholder="مثال: 3000"
                      value={commissionValue}
                      onChange={(e) =>
                        setCommissionDrafts((prev) => ({
                          ...prev,
                          [order.id]: e.target.value,
                        }))
                      }
                      onBlur={() => handleCommissionSave(order)}
                      className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-[#0F172A] outline-none focus:border-[#0F172A]"
                    />
                    <button
                      type="button"
                      onClick={() => handleCommissionSave(order)}
                      className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-200"
                    >
                      حفظ
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleCommissionPaid(order)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                      order.commissionPaid
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      حالة السداد: {order.commissionPaid ? 'مدفوعة' : 'غير مدفوعة'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
