import type { OrderRecord } from '../types';
import { computeStoredWorkerNetPayout } from './commission';

export type FinancePeriod = 'today' | 'month' | 'all';

export interface AdminFinancialSummary {
  // الكتلة 1: عمولات عون (دخل المنصة فقط)
  completedCommissions: number;
  estimatedActiveCommissions: number;
  completedOrdersCount: number;
  activePricedOrdersCount: number;

  // تفصيل إيرادات منصة «عون» (الطلبات المكتملة في الفترة)
  customerNormalCommissions: number;
  emergencyCommissions: number;
  workerNoDashboardCommissions: number;
  employeeB2bCommissions: number;
  totalLoyaltyDiscounts: number;
  netPlatformIncome: number;

  // تفصيل الإيرادات التقديرية النشطة (مؤكد / في الطريق / وصل / بانتظار الإغلاق)
  activeEmployeeB2bCommissions: number;

  // الكتلة 2: مستحقات مقدّمي الخدمة (أمانات وأجور — يومية فقط ومعزولة تماماً عن دخل عون وعن B2B)
  unpaidWorkerWages: number;
  unpaidOrdersCount: number;
  paidWorkerWages: number;
  paidOrdersCount: number;
  totalEmergencySpeedBonuses: number;
  totalWarningDeductions: number;
  totalTransferFees: number;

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

/**
 * يستخرج عمولة عون الفعلية للطلب مع توافق عكسي كامل:
 * - إذا وُجدت لقطات v6.1 فيُعتمد (customer_commission_snapshot - loyalty_discount_amount) + worker_commission_snapshot
 *   عند غياب commission_amount أو عند توفر اللقطات، مع أولوية القيمة المخزّنة الصريحة commission_amount إذا كانت مضبوطة.
 */
export function getEffectiveOrderCommission(order: OrderRecord): number {
  if (order.commission_amount !== null && order.commission_amount !== undefined) {
    return toSafeMoney(order.commission_amount);
  }
  const hasSnapshot =
    order.customer_commission_snapshot !== null &&
    order.customer_commission_snapshot !== undefined;
  if (!hasSnapshot) return 0;

  const netCust = Math.max(
    0,
    toSafeMoney(order.customer_commission_snapshot) -
      toSafeMoney(order.loyalty_discount_amount)
  );
  const workerComm = toSafeMoney(order.worker_commission_snapshot);
  return netCust + workerComm;
}

/**
 * يستخرج صافي مستحقات مقدّم الخدمة للطلب (مع توافق عكسي للطلبات التاريخية التي تخلو من اللقطات).
 */
export function getEffectiveWorkerPayable(order: OrderRecord): number {
  if (order.order_type === 'employee') return 0;
  const hasV61Fields =
    order.worker_commission_snapshot !== undefined ||
    order.emergency_speed_bonus !== undefined ||
    order.warning_deduction_amount !== undefined ||
    order.transfer_fee_amount !== undefined;

  if (!hasV61Fields) {
    return toSafeMoney(order.worker_wage);
  }
  return computeStoredWorkerNetPayout(order).netPayout;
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
 * - يدعم حالات v6.1 النشطة (on_the_way, arrived) واللقطات التاريخية بأمان.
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
    customerNormalCommissions: 0,
    emergencyCommissions: 0,
    workerNoDashboardCommissions: 0,
    employeeB2bCommissions: 0,
    totalLoyaltyDiscounts: 0,
    netPlatformIncome: 0,
    activeEmployeeB2bCommissions: 0,
    unpaidWorkerWages: 0,
    unpaidOrdersCount: 0,
    paidWorkerWages: 0,
    paidOrdersCount: 0,
    totalEmergencySpeedBonuses: 0,
    totalWarningDeductions: 0,
    totalTransferFees: 0,
    cancelledOrdersCount: 0,
    totalRefunds: 0,
    totalCancellationFees: 0,
  };

  for (const order of orders) {
    const isEmployee = order.order_type === 'employee';
    const wage = getEffectiveWorkerPayable(order);
    const comm = getEffectiveOrderCommission(order);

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

      if (isEmployee) {
        const b2bComm =
          order.customer_commission_snapshot !== null &&
          order.customer_commission_snapshot !== undefined
            ? toSafeMoney(order.customer_commission_snapshot)
            : comm;
        summary.employeeB2bCommissions += b2bComm;
        summary.completedCommissions += b2bComm;
      } else {
        const hasCustSnapshot =
          order.customer_commission_snapshot !== null &&
          order.customer_commission_snapshot !== undefined;
        if (hasCustSnapshot) {
          const rawCust = toSafeMoney(order.customer_commission_snapshot);
          const loyaltyDisc = toSafeMoney(order.loyalty_discount_amount);
          const workerComm = toSafeMoney(order.worker_commission_snapshot);
          if (order.is_emergency) {
            summary.emergencyCommissions += rawCust;
          } else {
            summary.customerNormalCommissions += rawCust;
          }
          summary.workerNoDashboardCommissions += workerComm;
          summary.totalLoyaltyDiscounts += loyaltyDisc;
          summary.completedCommissions += Math.max(0, rawCust - loyaltyDisc) + workerComm;
        } else {
          // توافق عكسي للطلبات التاريخية التي لقطاتها NULL
          if (order.is_emergency) {
            summary.emergencyCommissions += comm;
          } else {
            summary.customerNormalCommissions += comm;
          }
          summary.completedCommissions += comm;
        }
      }
    } else if (
      (order.status === 'confirmed' ||
        order.status === 'on_the_way' ||
        order.status === 'arrived' ||
        order.status === 'pending_admin_review') &&
      isInFinancePeriod(order.confirmed_at, order.created_at, startMs)
    ) {
      summary.estimatedActiveCommissions += comm;
      if (isEmployee) {
        summary.activeEmployeeB2bCommissions += comm;
      }
      if (comm > 0) summary.activePricedOrdersCount += 1;
    }

    // أمانات ومستحقات الحرفيين — الطلبات اليومية فقط (تُستثنى طلبات الشركات B2B نهائياً)
    if (!isEmployee) {
      const isUnpaidTrackable =
        (order.status === 'completed' || order.status === 'pending_admin_review') &&
        order.worker_payout_status === 'unpaid' &&
        isInFinancePeriod(
          order.completed_at ?? order.pending_admin_review_at ?? order.worker_marked_done_at,
          order.created_at,
          startMs
        );

      const isPaidTrackable =
        order.worker_payout_status === 'paid' &&
        isInFinancePeriod(
          order.payout_date ?? order.completed_at,
          order.created_at,
          startMs
        );

      if (isUnpaidTrackable) {
        summary.unpaidWorkerWages += wage;
        if (wage > 0) summary.unpaidOrdersCount += 1;
      }

      if (isPaidTrackable) {
        summary.paidWorkerWages += wage;
        summary.paidOrdersCount += 1;
      }

      if (isUnpaidTrackable || isPaidTrackable) {
        summary.totalEmergencySpeedBonuses += toSafeMoney(order.emergency_speed_bonus);
        summary.totalWarningDeductions += toSafeMoney(order.warning_deduction_amount);
        summary.totalTransferFees += toSafeMoney(order.transfer_fee_amount);
      }
    }
  }

  summary.netPlatformIncome =
    summary.customerNormalCommissions +
    summary.emergencyCommissions +
    summary.workerNoDashboardCommissions +
    summary.employeeB2bCommissions -
    summary.totalLoyaltyDiscounts;

  return summary;
}

export function formatYerAmount(value: number | null | undefined): string {
  return Math.round(toSafeMoney(value)).toLocaleString('en-US');
}
