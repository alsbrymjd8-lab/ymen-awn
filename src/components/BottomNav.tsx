import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  ClipboardList,
  Grid2x2,
  Home,
  Plus,
  UserCircle2,
} from 'lucide-react';
import { OrderModeSheet } from './OrderModeSheet';

/**
 * الشريط السفلي العائم للجوال (RTL: من اليمين إلى اليسار).
 * لا يحتوي أبداً على أي رابط لـ /admin أو /agent.
 */
export function BottomNav() {
  const [sheetOpen, setSheetOpen] = useState(false);

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-[10px] font-bold transition ${
      isActive
        ? 'text-[var(--brand-primary)] dark:text-[var(--brand-accent)]'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
    }`;

  return (
    <>
      <nav
        aria-label="التنقل الرئيسي"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))] md:hidden"
      >
        <div className="pointer-events-auto relative mx-auto grid max-w-md grid-cols-5 items-center rounded-3xl border border-[var(--border-soft)] bg-[var(--nav-bg)] px-1.5 py-1.5 shadow-[var(--shadow-float)] backdrop-blur-md">
          {/* 1) الرئيسية */}
          <NavLink to="/" end className={navItemClass}>
            {({ isActive }) => (
              <>
                <Home className="h-5 w-5" strokeWidth={isActive ? 2.4 : 1.9} />
                <span>الرئيسية</span>
              </>
            )}
          </NavLink>

          {/* 2) الخدمات */}
          <NavLink to="/services" className={navItemClass}>
            {({ isActive }) => (
              <>
                <Grid2x2 className="h-5 w-5" strokeWidth={isActive ? 2.4 : 1.9} />
                <span>الخدمات</span>
              </>
            )}
          </NavLink>

          {/* 3) الزر الدائري البارز في المنتصف: اطلب */}
          <div className="flex flex-col items-center justify-center">
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-label="اطلب خدمة"
              className="group -mt-7 flex h-14 w-14 flex-col items-center justify-center rounded-full border-4 border-[var(--surface-bg)] bg-[var(--brand-primary)] text-white shadow-[var(--shadow-float)] ring-2 ring-[var(--brand-secondary)]/30 transition hover:bg-[var(--brand-primary-hover)] active:scale-95"
            >
              <Plus
                className="h-6 w-6 text-white transition group-hover:rotate-90"
                strokeWidth={2.8}
              />
            </button>
            <span className="mt-0.5 text-[10px] font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              اطلب
            </span>
          </div>

          {/* 4) طلباتي */}
          <NavLink to="/my-orders" className={navItemClass}>
            {({ isActive }) => (
              <>
                <ClipboardList className="h-5 w-5" strokeWidth={isActive ? 2.4 : 1.9} />
                <span>طلباتي</span>
              </>
            )}
          </NavLink>

          {/* 5) حساب عامل */}
          <NavLink to="/worker" className={navItemClass}>
            {({ isActive }) => (
              <>
                <UserCircle2 className="h-5 w-5" strokeWidth={isActive ? 2.4 : 1.9} />
                <span>حساب عامل</span>
              </>
            )}
          </NavLink>
        </div>
      </nav>

      <OrderModeSheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)} />
    </>
  );
}
