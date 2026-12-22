import { isDemoMode, isSupabaseConfigured } from '../lib/supabase';
import type { DataAdapter } from '../types';
import { supabaseAdapter } from './supabaseAdapter';

type DemoAdapterWithReset = DataAdapter & { resetAllDemoData: () => Promise<void> };

let demoAdapterPromise: Promise<DemoAdapterWithReset> | null = null;

function loadDemoAdapter(): Promise<DemoAdapterWithReset> {
  if (!demoAdapterPromise) {
    demoAdapterPromise = import('./demoAdapter').then((m) => m.demoAdapter);
  }
  return demoAdapterPromise;
}

/**
 * محوّل معاينة كسول (Dynamic Import) حتى لا تُحمَّل ملفات demoAdapter و demoSeed و demoDb
 * ضمن الحزمة الرئيسية للعميل في وضع الإنتاج.
 */
function createLazyDemoAdapter(): DataAdapter {
  const lazyCall =
    <K extends keyof DataAdapter>(method: K) =>
    async (...args: unknown[]) => {
      const adapter = await loadDemoAdapter();
      const fn = adapter[method] as (...fnArgs: unknown[]) => unknown;
      return fn.apply(adapter, args);
    };

  return {
    mode: 'demo',
    getSession: lazyCall('getSession') as DataAdapter['getSession'],
    signInWithIdentifier: lazyCall('signInWithIdentifier') as DataAdapter['signInWithIdentifier'],
    signInDemoRole: lazyCall('signInDemoRole') as DataAdapter['signInDemoRole'],
    signOut: lazyCall('signOut') as DataAdapter['signOut'],
    onAuthStateChange(callback) {
      let active = true;
      let unsub: (() => void) | null = null;
      void loadDemoAdapter().then((adapter) => {
        if (!active) return;
        unsub = adapter.onAuthStateChange(callback);
      });
      return () => {
        active = false;
        if (unsub) unsub();
      };
    },

    getGovernorates: lazyCall('getGovernorates') as DataAdapter['getGovernorates'],
    getDistricts: lazyCall('getDistricts') as DataAdapter['getDistricts'],
    getTradeCategories: lazyCall('getTradeCategories') as DataAdapter['getTradeCategories'],
    getTrades: lazyCall('getTrades') as DataAdapter['getTrades'],
    getSettings: lazyCall('getSettings') as DataAdapter['getSettings'],
    updateSettings: lazyCall('updateSettings') as DataAdapter['updateSettings'],

    createOrder: lazyCall('createOrder') as DataAdapter['createOrder'],
    getOrderForCustomer: lazyCall('getOrderForCustomer') as DataAdapter['getOrderForCustomer'],
    acceptQuoteAndSubmitPayment: lazyCall(
      'acceptQuoteAndSubmitPayment'
    ) as DataAdapter['acceptQuoteAndSubmitPayment'],
    rejectQuoteOrCancelBeforePayment: lazyCall(
      'rejectQuoteOrCancelBeforePayment'
    ) as DataAdapter['rejectQuoteOrCancelBeforePayment'],
    submitCustomerCompletionAndRating: lazyCall(
      'submitCustomerCompletionAndRating'
    ) as DataAdapter['submitCustomerCompletionAndRating'],

    registerWorker: lazyCall('registerWorker') as DataAdapter['registerWorker'],
    getAgentRegisteredWorkers: lazyCall(
      'getAgentRegisteredWorkers'
    ) as DataAdapter['getAgentRegisteredWorkers'],
    agentResubmitWorkerDocs: lazyCall(
      'agentResubmitWorkerDocs'
    ) as DataAdapter['agentResubmitWorkerDocs'],
    getWorkerDashboardData: lazyCall(
      'getWorkerDashboardData'
    ) as DataAdapter['getWorkerDashboardData'],
    updateWorkerOwnProfile: lazyCall(
      'updateWorkerOwnProfile'
    ) as DataAdapter['updateWorkerOwnProfile'],
    uploadWorkerAvatar: lazyCall('uploadWorkerAvatar') as DataAdapter['uploadWorkerAvatar'],
    uploadWorkerWorkPhoto: lazyCall('uploadWorkerWorkPhoto') as DataAdapter['uploadWorkerWorkPhoto'],
    workerMarkOrderDone: lazyCall('workerMarkOrderDone') as DataAdapter['workerMarkOrderDone'],
    markNotificationRead: lazyCall('markNotificationRead') as DataAdapter['markNotificationRead'],
    subscribeToWorkerNotifications(workerId, onNotification) {
      let active = true;
      let unsub: (() => void) | null = null;
      void loadDemoAdapter().then((adapter) => {
        if (!active) return;
        unsub = adapter.subscribeToWorkerNotifications(workerId, onNotification);
      });
      return () => {
        active = false;
        if (unsub) unsub();
      };
    },

    listAllWorkers: lazyCall('listAllWorkers') as DataAdapter['listAllWorkers'],
    adminUpdateWorker: lazyCall('adminUpdateWorker') as DataAdapter['adminUpdateWorker'],
    adminGetWorkerDashboardPreview: lazyCall(
      'adminGetWorkerDashboardPreview'
    ) as DataAdapter['adminGetWorkerDashboardPreview'],
    adminUpdateWorkerProfile: lazyCall(
      'adminUpdateWorkerProfile'
    ) as DataAdapter['adminUpdateWorkerProfile'],
    changeOwnPasswordWithCurrent: lazyCall(
      'changeOwnPasswordWithCurrent'
    ) as DataAdapter['changeOwnPasswordWithCurrent'],
    listAllOrders: lazyCall('listAllOrders') as DataAdapter['listAllOrders'],
    adminUpdateOrder: lazyCall('adminUpdateOrder') as DataAdapter['adminUpdateOrder'],
    listProfiles: lazyCall('listProfiles') as DataAdapter['listProfiles'],
    adminManageUser: lazyCall('adminManageUser') as DataAdapter['adminManageUser'],
    createNotification: lazyCall('createNotification') as DataAdapter['createNotification'],
    createNotificationsBulk: lazyCall(
      'createNotificationsBulk'
    ) as DataAdapter['createNotificationsBulk'],
    sendWorkerPush: lazyCall('sendWorkerPush') as DataAdapter['sendWorkerPush'],
    sendWorkersPushBatch: lazyCall('sendWorkersPushBatch') as DataAdapter['sendWorkersPushBatch'],
    updateOwnPassword: lazyCall('updateOwnPassword') as DataAdapter['updateOwnPassword'],

    upsertGovernorate: lazyCall('upsertGovernorate') as DataAdapter['upsertGovernorate'],
    upsertDistrict: lazyCall('upsertDistrict') as DataAdapter['upsertDistrict'],
    upsertTradeCategory: lazyCall('upsertTradeCategory') as DataAdapter['upsertTradeCategory'],
    deleteTradeCategory: lazyCall('deleteTradeCategory') as DataAdapter['deleteTradeCategory'],
    upsertTrade: lazyCall('upsertTrade') as DataAdapter['upsertTrade'],

    getSignedFileUrl: lazyCall('getSignedFileUrl') as DataAdapter['getSignedFileUrl'],
  };
}

/**
 * محوّل البيانات الموحّد لمنصة عون 2.0.
 * يستخدم Supabase تلقائياً عند توفر المفاتيح، وإلا يحمّل محوّل المعاينة المحلي عبر Dynamic import فقط.
 */
export const dataAdapter: DataAdapter = isSupabaseConfigured
  ? supabaseAdapter
  : createLazyDemoAdapter();

export { isDemoMode, isSupabaseConfigured };

/**
 * إعادة ضبط بيانات المعاينة المحلية (تعمل في وضع المعاينة المحلي فقط).
 */
export async function resetDemoPreviewState(): Promise<void> {
  if (!isDemoMode) return;
  const adapter = await loadDemoAdapter();
  await adapter.resetAllDemoData();
}
