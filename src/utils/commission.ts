import type {
  AppSettings,
  CommissionType,
  OrderRecord,
  OrderType,
  WorkerProfileMode,
} from '../types';
import {
  DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_TYPE,
  DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_VALUE,
  DEFAULT_CUSTOMER_NORMAL_COMMISSION_TYPE,
  DEFAULT_CUSTOMER_NORMAL_COMMISSION_VALUE,
  DEFAULT_EMPLOYEE_COMMISSION_TYPE,
  DEFAULT_EMPLOYEE_COMMISSION_VALUE,
  DEFAULT_LOYALTY_DISCOUNT_CAP,
  DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_TYPE,
  DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_VALUE,
} from './constants';

export interface CalculateOrderCommissionInput {
  orderType?: OrderType;
  isEmergency?: boolean;
  workerWage?: number | null;
  agreedSalary?: number | null;
  workerProfileMode?: WorkerProfileMode | null;
  applyLoyaltyDiscount?: boolean;
  emergencySpeedBonus?: number | null;
  warningDeductionAmount?: number | null;
  transferFeeAmount?: number | null;
  settings?: Partial<AppSettings> | null;
}

export interface CalculateOrderCommissionResult {
  order_type: OrderType;
  worker_profile_mode_snapshot: WorkerProfileMode;
  customer_commission_type_snapshot: CommissionType;
  customer_commission_rate_snapshot: number;
  customer_commission_base_snapshot: number;
  customer_commission_snapshot: number;
  worker_commission_type_snapshot: CommissionType;
  worker_commission_rate_snapshot: number;
  worker_commission_snapshot: number;
  loyalty_discount_applied: boolean;
  loyalty_discount_amount: number;
  emergency_speed_bonus: number;
  warning_deduction_amount: number;
  transfer_fee_amount: number;
  /** ما يدفعه العميل (أو الشركة في B2B) */
  final_price: number;
  /** صافي دخل منصة عون من العميل + العامل (متوافق مع adminFinance.ts) */
  commission_amount: number;
  /** صافي تحويل مقدّم الخدمة قبل رسوم التحويل وبعد المكافأة والخصم */
  worker_net_before_transfer: number;
  /** صافي التحويل الفعلي لمقدّم الخدمة (قد يكون سالباً نظرياً عند خصومات تتجاوز الأجر؛ يُقاس العجز بشكل منفصل) */
  worker_net_payout: number;
  has_payout_deficit: boolean;
  payout_deficit_amount: number;
}

function safeNonNegative(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function computeCommissionValue(
  baseAmount: number,
  type: CommissionType,
  rateOrFixed: number
): number {
  const safeBase = safeNonNegative(baseAmount);
  const safeRate = safeNonNegative(rateOrFixed);
  if (type === 'fixed') {
    return Math.round(safeRate);
  }
  return Math.round((safeBase * safeRate) / 100);
}

/**
 * دالة نقية لحساب عمولات النسخة 6.1 بدقة تامة:
 * - الطلب اليومي العادي: عميل (افتراضي 10%)، حرفي with_dashboard = 0%، حرفي no_dashboard = 10%.
 * - طلب الطوارئ: عميل (افتراضي 25% تحلّ محل الـ 10% ولا تُجمع فوقها)، الحرفي حسب وضعه.
 * - خصم الولاء (الطلب الرابع العادي فقط): يعفي عمولة العميل بسقف loyalty_discount_cap،
 *   ويستثني الطوارئ وB2B، ولا يُلغي عمولة الحرفي في no_dashboard.
 * - توظيف الشركات B2B: العمولة على الشركة فقط (ثابت أو % من agreed_salary)، عمولة الموظف 0،
 *   وfinal_price للشركة هو عمولة عون فقط (وليس راتب الموظف).
 */
export function calculateOrderCommission(
  input: CalculateOrderCommissionInput
): CalculateOrderCommissionResult {
  const orderType: OrderType = input.orderType === 'employee' ? 'employee' : 'daily';
  const isEmergency = orderType === 'daily' && Boolean(input.isEmergency);
  const profileMode: WorkerProfileMode =
    input.workerProfileMode === 'with_dashboard' ? 'with_dashboard' : 'no_dashboard';

  const settings = input.settings ?? {};
  const bonus = safeNonNegative(input.emergencySpeedBonus);
  const warningDeduction = safeNonNegative(input.warningDeductionAmount);
  const transferFee = safeNonNegative(input.transferFeeAmount);

  if (orderType === 'employee') {
    const empBase = safeNonNegative(input.agreedSalary);
    const empType: CommissionType =
      settings.employee_commission_type === 'percentage'
        ? 'percentage'
        : DEFAULT_EMPLOYEE_COMMISSION_TYPE;
    const empRate =
      settings.employee_commission_value !== undefined
        ? safeNonNegative(settings.employee_commission_value)
        : DEFAULT_EMPLOYEE_COMMISSION_VALUE;

    const companyCommission = computeCommissionValue(empBase, empType, empRate);

    return {
      order_type: 'employee',
      worker_profile_mode_snapshot: profileMode,
      customer_commission_type_snapshot: empType,
      customer_commission_rate_snapshot: empRate,
      customer_commission_base_snapshot: empBase,
      customer_commission_snapshot: companyCommission,
      worker_commission_type_snapshot: 'fixed',
      worker_commission_rate_snapshot: 0,
      worker_commission_snapshot: 0,
      loyalty_discount_applied: false,
      loyalty_discount_amount: 0,
      emergency_speed_bonus: 0,
      warning_deduction_amount: 0,
      transfer_fee_amount: 0,
      final_price: companyCommission,
      commission_amount: companyCommission,
      worker_net_before_transfer: 0,
      worker_net_payout: 0,
      has_payout_deficit: false,
      payout_deficit_amount: 0,
    };
  }

  const wage = safeNonNegative(input.workerWage);

  const custType: CommissionType = isEmergency
    ? settings.customer_emergency_commission_type === 'fixed'
      ? 'fixed'
      : DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_TYPE
    : settings.customer_normal_commission_type === 'fixed'
      ? 'fixed'
      : DEFAULT_CUSTOMER_NORMAL_COMMISSION_TYPE;

  const custRate = isEmergency
    ? settings.customer_emergency_commission_value !== undefined
      ? safeNonNegative(settings.customer_emergency_commission_value)
      : DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_VALUE
    : settings.customer_normal_commission_value !== undefined
      ? safeNonNegative(settings.customer_normal_commission_value)
      : DEFAULT_CUSTOMER_NORMAL_COMMISSION_VALUE;

  const rawCustomerCommission = computeCommissionValue(wage, custType, custRate);

  // الولاء: يستثني الطوارئ وB2B، ويعفي عمولة العميل بسقف loyalty_discount_cap فقط
  const loyaltyEligible = !isEmergency && Boolean(input.applyLoyaltyDiscount);
  const loyaltyCap =
    settings.loyalty_discount_cap !== undefined
      ? safeNonNegative(settings.loyalty_discount_cap)
      : DEFAULT_LOYALTY_DISCOUNT_CAP;
  const loyaltyDiscountAmount = loyaltyEligible
    ? Math.min(rawCustomerCommission, loyaltyCap)
    : 0;

  const netCustomerCommission = Math.max(0, rawCustomerCommission - loyaltyDiscountAmount);

  // عمولة الحرفي: 0 في with_dashboard، ومن الإعدادات في no_dashboard (ولا تتأثر بولاء العميل)
  const workerCommType: CommissionType =
    profileMode === 'no_dashboard'
      ? settings.worker_no_dashboard_commission_type === 'fixed'
        ? 'fixed'
        : DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_TYPE
      : 'fixed';

  const workerCommRate =
    profileMode === 'no_dashboard'
      ? settings.worker_no_dashboard_commission_value !== undefined
        ? safeNonNegative(settings.worker_no_dashboard_commission_value)
        : DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_VALUE
      : 0;

  const workerCommission =
    profileMode === 'no_dashboard'
      ? computeCommissionValue(wage, workerCommType, workerCommRate)
      : 0;

  const finalPrice = Math.max(0, wage + netCustomerCommission);
  const totalAwnCommission = netCustomerCommission + workerCommission;

  const netBeforeTransfer = wage - workerCommission + bonus - warningDeduction;
  const rawPayout = netBeforeTransfer - transferFee;
  const hasDeficit = rawPayout < 0;

  return {
    order_type: 'daily',
    worker_profile_mode_snapshot: profileMode,
    customer_commission_type_snapshot: custType,
    customer_commission_rate_snapshot: custRate,
    customer_commission_base_snapshot: wage,
    customer_commission_snapshot: rawCustomerCommission,
    worker_commission_type_snapshot: workerCommType,
    worker_commission_rate_snapshot: workerCommRate,
    worker_commission_snapshot: workerCommission,
    loyalty_discount_applied: loyaltyEligible && loyaltyDiscountAmount > 0,
    loyalty_discount_amount: loyaltyDiscountAmount,
    emergency_speed_bonus: bonus,
    warning_deduction_amount: warningDeduction,
    transfer_fee_amount: transferFee,
    final_price: finalPrice,
    commission_amount: totalAwnCommission,
    worker_net_before_transfer: netBeforeTransfer,
    worker_net_payout: Math.max(0, rawPayout),
    has_payout_deficit: hasDeficit,
    payout_deficit_amount: hasDeficit ? Math.abs(rawPayout) : 0,
  };
}

/**
 * يحسب صافي تحويل الحرفي لطلب مخزّن (مع توافق عكسي كامل للطلبات التاريخية التي تخلو من اللقطات).
 */
export function computeStoredWorkerNetPayout(
  order: Pick<
    OrderRecord,
    | 'order_type'
    | 'worker_wage'
    | 'worker_commission_snapshot'
    | 'emergency_speed_bonus'
    | 'warning_deduction_amount'
    | 'transfer_fee_amount'
  >
): {
  netBeforeTransfer: number;
  netPayout: number;
  hasDeficit: boolean;
  deficitAmount: number;
} {
  if (order.order_type === 'employee') {
    return { netBeforeTransfer: 0, netPayout: 0, hasDeficit: false, deficitAmount: 0 };
  }
  const wage = safeNonNegative(order.worker_wage);
  const workerComm = safeNonNegative(order.worker_commission_snapshot);
  const bonus = safeNonNegative(order.emergency_speed_bonus);
  const deduction = safeNonNegative(order.warning_deduction_amount);
  const transferFee = safeNonNegative(order.transfer_fee_amount);

  const netBeforeTransfer = wage - workerComm + bonus - deduction;
  const rawPayout = netBeforeTransfer - transferFee;
  const hasDeficit = rawPayout < 0;

  return {
    netBeforeTransfer,
    netPayout: Math.max(0, rawPayout),
    hasDeficit,
    deficitAmount: hasDeficit ? Math.abs(rawPayout) : 0,
  };
}
