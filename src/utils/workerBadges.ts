import type { WorkerBadgeTierId, WorkerStatusV2 } from '../types';

export interface WorkerBadgeMeta {
  id: WorkerBadgeTierId;
  label: string;
  colorClass: string;
  bgClass: string;
  borderClass: string;
  lucideIcon: 'ShieldCheck' | 'Award' | 'Flame' | 'Star' | 'Crown';
  minCompletedOrders: number;
  minRating?: number;
}

export const WORKER_BADGE_TIERS: WorkerBadgeMeta[] = [
  {
    id: 'elite',
    label: 'نخبة عون',
    colorClass: 'text-amber-700 dark:text-amber-300',
    bgClass: 'bg-amber-50 dark:bg-amber-950/40',
    borderClass: 'border-amber-300 dark:border-amber-700',
    lucideIcon: 'Crown',
    minCompletedOrders: 50,
    minRating: 4.5,
  },
  {
    id: 'pro',
    label: 'محترف عون',
    colorClass: 'text-purple-700 dark:text-purple-300',
    bgClass: 'bg-purple-50 dark:bg-purple-950/40',
    borderClass: 'border-purple-300 dark:border-purple-700',
    lucideIcon: 'Star',
    minCompletedOrders: 25,
  },
  {
    id: 'active',
    label: 'حرفي نشيط',
    colorClass: 'text-blue-700 dark:text-blue-300',
    bgClass: 'bg-blue-50 dark:bg-blue-950/40',
    borderClass: 'border-blue-300 dark:border-blue-700',
    lucideIcon: 'Flame',
    minCompletedOrders: 10,
  },
  {
    id: 'reliable',
    label: 'مُنجِز موثوق',
    colorClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 dark:bg-emerald-950/40',
    borderClass: 'border-emerald-300 dark:border-emerald-700',
    lucideIcon: 'Award',
    minCompletedOrders: 3,
  },
  {
    id: 'verified',
    label: 'موثّق',
    colorClass: 'text-slate-700 dark:text-slate-300',
    bgClass: 'bg-slate-100 dark:bg-slate-800/60',
    borderClass: 'border-slate-300 dark:border-slate-700',
    lucideIcon: 'ShieldCheck',
    minCompletedOrders: 0,
  },
];

/**
 * يحسب شارة مقدّم الخدمة وفق السلّم المعتمد (النسخة 6.1):
 * - موثّق: 0–2 طلبات عند approved
 * - مُنجِز موثوق: 3+
 * - حرفي نشيط: 10+
 * - محترف عون: 25+
 * - نخبة عون: 50+ بتقييم >= 4.5
 * وتُحجب الشارة كلياً عن الطلب إذا وُجد إنذار نشط مرتبط به أو لم يكن الحساب approved.
 */
export function getWorkerBadge(params: {
  status: WorkerStatusV2;
  completedOrdersCount: number;
  avgRating: number;
  hasActiveOrderWarning?: boolean;
}): WorkerBadgeMeta | null {
  if (params.hasActiveOrderWarning || params.status !== 'approved') {
    return null;
  }

  const count = Math.max(0, Number(params.completedOrdersCount) || 0);
  const rating = Math.max(0, Number(params.avgRating) || 0);

  if (count >= 50 && rating >= 4.5) {
    return WORKER_BADGE_TIERS[0];
  }
  if (count >= 25) {
    return WORKER_BADGE_TIERS[1];
  }
  if (count >= 10) {
    return WORKER_BADGE_TIERS[2];
  }
  if (count >= 3) {
    return WORKER_BADGE_TIERS[3];
  }
  return WORKER_BADGE_TIERS[4];
}

export function getWorkerBadgeMetaById(
  badgeId: WorkerBadgeTierId | null | undefined
): WorkerBadgeMeta | null {
  if (!badgeId) return null;
  return WORKER_BADGE_TIERS.find((tier) => tier.id === badgeId) ?? null;
}
