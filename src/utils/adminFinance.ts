import type { OrderRecord } from '../types';

export type FinancePeriod = 'today' | 'month' | 'all';

export interface AdminFinancialSummary {
  // الكتلة 1: عمولات عون (دخل المنصة فقط)
  completedCommissions: number;
  estimatedActiveCommissions: number;
  completedOrdersCount: number;
  activePricedOrdersCount: number;

  // الكتلة 2: مستحقات مقدّمي الخدمة (أمانات وأجور — معزولة تماماً عن عمولات عون)
  unpaidWorkerWages: number;
  unpaidOrdersCount: number;
  paidWorkerWages: number;
  paidOrdersCount: number;

  // سطر مرجعي منفصل للطلبات الملغاة (إن وُجدت)
  cancelledOrdersCount: number;
  totalRefunds: number;
  totalCancellationFees: number;
}

export function toSafeMoney(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getPeriodStartMs(period: FinancePeriod, referenceTimeMs: number): number | null {
  if (period === 'all') return null;
  const now = new Date(referenceTimeMs);
  return period === 'today'
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    : new Date(now.getFullYear(), now.getMonth(), 1).getTime();
}

function isInFinancePeriod(
  rawDate: string | null | undefined,
  fallbackDate: string,
  startMs: number | null
): boolean {
  if (startMs === null) return true;
  const ts = new Date(rawDate || fallbackDate).getTime();
  return Number.isFinite(ts) && ts >= startMs;
}

export function filterOrdersByFinancePeriod(
  orders: OrderRecord[],
  period: FinancePeriod,
  referenceTimeMs: number
): OrderRecord[] {
  const startMs = getPeriodStartMs(period, referenceTimeMs);
  if (startMs === null) return orders;

  return orders.filter((order) => {
    const primaryDate =
      order.status === 'completed'
        ? order.completed_at ?? order.created_at
        : order.status === 'cancelled'
          ? order.cancelled_at ?? order.created_at
          : order.created_at;
    return isInFinancePeriod(primaryDate, order.created_at, startMs);
  });
}

/**
 * يحسب الملخص المالي المفصول بدقة تامة:
 * - عمولات عون (دخل المنصة) لا تُدمج أبداً مع أجور ومستحقات مقدّمي الخدمة.
 * - عمولات الطلبات المكتملة تُحسب وفق completed_at (مع fallback لـ created_at للبيانات القديمة).
 * - الأجور المحوّلة تُحسب وفق payout_date (مع fallback لـ completed_at ثم created_at).
 */
export function computeAdminFinancialSummary(
  orders: OrderRecord[],
  period: FinancePeriod,
  referenceTimeMs: number
): AdminFinancialSummary {
  const startMs = getPeriodStartMs(period, referenceTimeMs);

  const summary: AdminFinancialSummary = {
    completedCommissions: 0,
    estimatedActiveCommissions: 0,
    completedOrdersCount: 0,
    activePricedOrdersCount: 0,
    unpaidWorkerWages: 0,
    unpaidOrdersCount: 0,
    paidWorkerWages: 0,
    paidOrdersCount: 0,
    cancelledOrdersCount: 0,
    totalRefunds: 0,
    totalCancellationFees: 0,
  };

  for (const order of orders) {
    const wage = toSafeMoney(order.worker_wage);
    const comm = toSafeMoney(order.commission_amount);

    if (order.status === 'cancelled') {
      if (isInFinancePeriod(order.cancelled_at, order.created_at, startMs)) {
        summary.cancelledOrdersCount += 1;
        summary.totalRefunds += toSafeMoney(order.refund_amount);
        summary.totalCancellationFees += toSafeMoney(order.cancellation_fee);
      }
      continue;
    }

    if (
      order.status === 'completed' &&
      isInFinancePeriod(order.completed_at, order.created_at, startMs)
    ) {
      summary.completedOrdersCount += 1;
      summary.completedCommissions += comm;
    } else if (
      (order.status === 'confirmed' || order.status === 'pending_admin_review') &&
      isInFinancePeriod(order.confirmed_at, order.created_at, startMs)
    ) {
      summary.estimatedActiveCommissions += comm;
      if (comm > 0) summary.activePricedOrdersCount += 1;
    }

    if (
      (order.status === 'completed' || order.status === 'pending_admin_review') &&
      order.worker_payout_status === 'unpaid' &&
      isInFinancePeriod(
        order.completed_at ?? order.worker_marked_done_at,
        order.created_at,
        startMs
      )
    ) {
      summary.unpaidWorkerWages += wage;
      if (wage > 0) summary.unpaidOrdersCount += 1;
    }

    if (
      order.worker_payout_status === 'paid' &&
      isInFinancePeriod(
        order.payout_date ?? order.completed_at,
        order.created_at,
        startMs
      )
    ) {
      summary.paidWorkerWages += wage;
      summary.paidOrdersCount += 1;
    }
  }

  return summary;
}

export function formatYerAmount(value: number | null | undefined): string {
  return Math.round(toSafeMoney(value)).toLocaleString('en-US');
}
