import { canonicalYemeniPhone } from './authIdentity';

export interface SavedCustomerOrderRef {
  order_code: string;
  tracking_token: string;
  phone: string;
  created_at: string;
}

const STORAGE_KEY = 'awn_customer_orders_v2';

export function readSavedCustomerOrders(): SavedCustomerOrderRef[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedCustomerOrderRef =>
          Boolean(
            item &&
              typeof item.order_code === 'string' &&
              typeof item.tracking_token === 'string' &&
              typeof item.phone === 'string'
          )
      )
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  } catch {
    return [];
  }
}

export function saveCustomerOrderRef(entry: SavedCustomerOrderRef): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized: SavedCustomerOrderRef = {
      order_code: entry.order_code.trim().toUpperCase(),
      tracking_token: entry.tracking_token.trim(),
      phone: canonicalYemeniPhone(entry.phone),
      created_at: entry.created_at || new Date().toISOString(),
    };
    const existing = readSavedCustomerOrders().filter(
      (item) => item.order_code.toUpperCase() !== normalized.order_code
    );
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([normalized, ...existing].slice(0, 30))
    );
  } catch {
    // Ignore storage errors
  }
}

export function removeCustomerOrderRef(orderCode: string): void {
  if (typeof window === 'undefined') return;
  try {
    const target = orderCode.trim().toUpperCase();
    const next = readSavedCustomerOrders().filter(
      (item) => item.order_code.toUpperCase() !== target
    );
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}
