import { isDemoMode, isSupabaseConfigured } from '../lib/supabase';
import { DEFAULT_SETTINGS, SEED_ORDERS, SEED_WORKERS } from '../data/seedData';
import type {
  CreateOrderInput,
  CreateWorkerInput,
  DataAdapter,
  OrderStatus,
  PlatformSettings,
  ServiceOrder,
  Worker,
  WorkerStatus,
} from '../types';
import { normalizeYemeniPhone } from '../utils/phone';
import { demoAdapter } from './demoAdapter';
import { supabaseAdapter } from './supabaseAdapter';

/**
 * Active v2.0 Data Adapter.
 * Automatically uses Supabase when VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY are valid,
 * and falls back safely to the IndexedDB-backed Demo Preview Adapter otherwise.
 */
export const dataAdapter: DataAdapter = isSupabaseConfigured
  ? supabaseAdapter
  : demoAdapter;

export { isDemoMode, isSupabaseConfigured };

/**
 * Resets demo IndexedDB state. Only callable when running in Demo Preview Mode.
 */
export async function resetDemoPreviewState(): Promise<void> {
  if (!isDemoMode) return;
  await demoAdapter.resetAllDemoData();
}

// ============================================================================
// @deprecated v1 Legacy Compatibility Layer
// Kept temporarily so existing Phase-0 UI pages remain buildable until Phase 2.
// Note: No hardcoded admin password exists anywhere in this module.
// ============================================================================

const STORAGE_KEYS = {
  INITIALIZED: 'awn_initialized_v1',
  ORDERS: 'awn_orders_v1',
  WORKERS: 'awn_workers_v1',
  SETTINGS: 'awn_settings_v1',
  DEMO_ROLE: 'awn_demo_session_role_v2',
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Avoid crashing if localStorage quota is exhausted in legacy screens.
  }
}

function ensureSeeded(): void {
  if (localStorage.getItem(STORAGE_KEYS.INITIALIZED)) {
    return;
  }
  writeJson(STORAGE_KEYS.WORKERS, SEED_WORKERS);
  writeJson(STORAGE_KEYS.ORDERS, SEED_ORDERS);
  writeJson(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
  try {
    localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
  } catch {
    // ignore storage errors
  }
}

function generateOrderId(existingOrders: ServiceOrder[]): string {
  const maxNum = existingOrders.reduce((max, order) => {
    const match = order.id.match(/AWN-(\d+)/);
    const num = match ? Number(match[1]) : 1000;
    return num > max ? num : max;
  }, 1000);
  return `AWN-${maxNum + 1}`;
}

function generateWorkerId(existingWorkers: Worker[]): string {
  const maxNum = existingWorkers.reduce((max, worker) => {
    const match = worker.id.match(/WRK-(\d+)/);
    const num = match ? Number(match[1]) : 100;
    return num > max ? num : max;
  }, 100);
  return `WRK-${maxNum + 1}`;
}

/** @deprecated Use `dataAdapter` for all v2.0 operations. */
export const dataService = {
  adapter: dataAdapter,
  isDemoMode,

  // ---------------- Orders ----------------
  getOrders(): ServiceOrder[] {
    ensureSeeded();
    const orders = readJson<ServiceOrder[]>(STORAGE_KEYS.ORDERS, []);
    return [...orders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  createOrder(input: CreateOrderInput): ServiceOrder {
    ensureSeeded();
    const orders = readJson<ServiceOrder[]>(STORAGE_KEYS.ORDERS, []);
    const newOrder: ServiceOrder = {
      id: generateOrderId(orders),
      profession: input.profession,
      location: input.location.trim(),
      description: input.description.trim(),
      image: input.image,
      preferredTime: input.preferredTime,
      customerName: input.customerName.trim(),
      customerWhatsapp: normalizeYemeniPhone(input.customerWhatsapp),
      status: 'new',
      commissionPaid: false,
      createdAt: new Date().toISOString(),
    };
    writeJson(STORAGE_KEYS.ORDERS, [newOrder, ...orders]);
    return newOrder;
  },

  updateOrder(
    orderId: string,
    patch: Partial<
      Pick<
        ServiceOrder,
        'status' | 'assignedWorkerId' | 'commissionAmount' | 'commissionPaid'
      >
    >
  ): ServiceOrder | null {
    ensureSeeded();
    const orders = readJson<ServiceOrder[]>(STORAGE_KEYS.ORDERS, []);
    let updated: ServiceOrder | null = null;
    const nextOrders = orders.map((order) => {
      if (order.id !== orderId) return order;
      updated = { ...order, ...patch };
      return updated;
    });
    if (updated) {
      writeJson(STORAGE_KEYS.ORDERS, nextOrders);
    }
    return updated;
  },

  assignWorkerToOrder(orderId: string, workerId: string): ServiceOrder | null {
    return this.updateOrder(orderId, {
      assignedWorkerId: workerId || undefined,
      status: workerId ? 'assigned' : 'new',
    });
  },

  updateOrderStatus(orderId: string, status: OrderStatus): ServiceOrder | null {
    return this.updateOrder(orderId, { status });
  },

  // ---------------- Workers ----------------
  getWorkers(): Worker[] {
    ensureSeeded();
    const workers = readJson<Worker[]>(STORAGE_KEYS.WORKERS, []);
    return [...workers].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  getVerifiedWorkers(): Worker[] {
    return this.getWorkers().filter((w) => w.status === 'verified');
  },

  createWorker(input: CreateWorkerInput): Worker {
    ensureSeeded();
    const workers = readJson<Worker[]>(STORAGE_KEYS.WORKERS, []);
    const newWorker: Worker = {
      id: generateWorkerId(workers),
      fullName: input.fullName.trim(),
      profession: input.profession,
      extraSkills: input.extraSkills?.trim() || undefined,
      experienceYears: Number.isFinite(input.experienceYears)
        ? Math.max(0, input.experienceYears)
        : 0,
      location: input.location.trim(),
      whatsapp: normalizeYemeniPhone(input.whatsapp),
      idCardImage: input.idCardImage,
      portfolioImages: input.portfolioImages.slice(0, 3),
      status: 'pending',
      internalRating: 0,
      createdAt: new Date().toISOString(),
    };
    writeJson(STORAGE_KEYS.WORKERS, [newWorker, ...workers]);
    return newWorker;
  },

  updateWorker(
    workerId: string,
    patch: Partial<Pick<Worker, 'status' | 'internalNotes' | 'internalRating'>>
  ): Worker | null {
    ensureSeeded();
    const workers = readJson<Worker[]>(STORAGE_KEYS.WORKERS, []);
    let updated: Worker | null = null;
    const nextWorkers = workers.map((worker) => {
      if (worker.id !== workerId) return worker;
      updated = { ...worker, ...patch };
      return updated;
    });
    if (updated) {
      writeJson(STORAGE_KEYS.WORKERS, nextWorkers);
    }
    return updated;
  },

  updateWorkerStatus(workerId: string, status: WorkerStatus): Worker | null {
    return this.updateWorker(workerId, { status });
  },

  // ---------------- Settings ----------------
  getSettings(): PlatformSettings {
    ensureSeeded();
    const stored = readJson<Partial<PlatformSettings>>(
      STORAGE_KEYS.SETTINGS,
      DEFAULT_SETTINGS
    );
    return {
      adminWhatsapp: stored.adminWhatsapp || DEFAULT_SETTINGS.adminWhatsapp,
      apkDownloadUrl:
        stored.apkDownloadUrl !== undefined
          ? stored.apkDownloadUrl
          : DEFAULT_SETTINGS.apkDownloadUrl,
    };
  },

  updateSettings(patch: Partial<PlatformSettings>): PlatformSettings {
    ensureSeeded();
    const current = this.getSettings();
    const next: PlatformSettings = {
      adminWhatsapp: patch.adminWhatsapp
        ? normalizeYemeniPhone(patch.adminWhatsapp)
        : current.adminWhatsapp,
      apkDownloadUrl:
        patch.apkDownloadUrl !== undefined
          ? patch.apkDownloadUrl.trim()
          : current.apkDownloadUrl,
    };
    writeJson(STORAGE_KEYS.SETTINGS, next);
    window.dispatchEvent(new CustomEvent('awn-settings-updated', { detail: next }));
    return next;
  },

  // ---------------- Demo Session Helpers ----------------
  isAdminAuthenticated(): boolean {
    if (!isDemoMode) return false;
    return sessionStorage.getItem(STORAGE_KEYS.DEMO_ROLE) === 'admin';
  },

  enterDemoAdmin(): boolean {
    if (!isDemoMode) return false;
    sessionStorage.setItem(STORAGE_KEYS.DEMO_ROLE, 'admin');
    return true;
  },

  logoutAdmin(): void {
    sessionStorage.removeItem(STORAGE_KEYS.DEMO_ROLE);
    void dataAdapter.signOut();
  },

  // ---------------- Demo Reset ----------------
  resetDemoData(): void {
    if (!isDemoMode) return;
    writeJson(STORAGE_KEYS.WORKERS, SEED_WORKERS);
    writeJson(STORAGE_KEYS.ORDERS, SEED_ORDERS);
    writeJson(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
    try {
      localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
    } catch {
      // ignore
    }
    void demoAdapter.resetAllDemoData();
    window.dispatchEvent(
      new CustomEvent('awn-settings-updated', { detail: DEFAULT_SETTINGS })
    );
  },
};
