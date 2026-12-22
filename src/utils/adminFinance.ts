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

export function filterOrdersByFinancePeriod(
  orders: OrderRecord[],
  period: FinancePeriod,
  referenceTimeMs: number
): OrderRecord[] {
  if (period === 'all') return orders;

  const now = new Date(referenceTimeMs);
  const startMs =
    period === 'today'
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
      : new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  return orders.filter((order) => {
    const createdMs = new Date(order.created_at).getTime();
    return Number.isFinite(createdMs) && createdMs >= startMs;
  });
}

/**
 * يحسب الملخص المالي المفصول بدقة تامة:
 * - عمولات عون (دخل المنصة) لا تُدمج أبداً مع أجور ومستحقات مقدّمي الخدمة.
 * - يستثني الطلبات الملغاة من العمولات والأجور، ويعرض مبالغ الاسترجاع وخصم المواصلات منفصلةً كمرجع فقط.
 */
export function computeAdminFinancialSummary(
  orders: OrderRecord[],
  period: FinancePeriod,
  referenceTimeMs: number
): AdminFinancialSummary {
  const scoped = filterOrdersByFinancePeriod(orders, period, referenceTimeMs);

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

  for (const order of scoped) {
    const wage = toSafeMoney(order.worker_wage);
    const comm = toSafeMoney(order.commission_amount);

    if (order.status === 'cancelled') {
      summary.cancelledOrdersCount += 1;
      summary.totalRefunds += toSafeMoney(order.refund_amount);
      summary.totalCancellationFees += toSafeMoney(order.cancellation_fee);
      continue;
    }

    if (order.status === 'completed') {
      summary.completedOrdersCount += 1;
      summary.completedCommissions += comm;
    } else if (
      order.status === 'confirmed' ||
      order.status === 'pending_admin_review'
    ) {
      summary.estimatedActiveCommissions += comm;
      if (comm > 0) summary.activePricedOrdersCount += 1;
    }

    if (
      (order.status === 'completed' || order.status === 'pending_admin_review') &&
      order.worker_payout_status === 'unpaid'
    ) {
      summary.unpaidWorkerWages += wage;
      if (wage > 0) summary.unpaidOrdersCount += 1;
    }

    if (order.worker_payout_status === 'paid') {
      summary.paidWorkerWages += wage;
      summary.paidOrdersCount += 1;
    }
  }

  return summary;
}

export function formatYerAmount(value: number | null | undefined): string {
  return Math.round(toSafeMoney(value)).toLocaleString('en-US');
}
