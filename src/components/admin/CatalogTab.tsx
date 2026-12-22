import { useState } from 'react';
import { Eye, EyeOff, MapPin, Plus, Star, Wrench } from 'lucide-react';
import { dataAdapter } from '../../services/dataService';
import type { District, Governorate, Trade, TradeCategory } from '../../types';

interface CatalogTabProps {
  governorates: Governorate[];
  districts: District[];
  categories: TradeCategory[];
  trades: Trade[];
  onRefresh: () => Promise<void>;
}

export function CatalogTab({
  governorates,
  districts,
  categories,
  trades,
  onRefresh,
}: CatalogTabProps) {
  const [subTab, setSubTab] = useState<'locations' | 'trades'>('locations');
  const [toast, setToast] = useState('');

  // Add forms
  const [newGovName, setNewGovName] = useState('');
  const [newDistGovId, setNewDistGovId] = useState(governorates[0]?.id ?? '');
  const [newDistName, setNewDistName] = useState('');

  const [newCatName, setNewCatName] = useState('');
  const [newTradeCatId, setNewTradeCatId] = useState(categories[0]?.id ?? '');
  const [newTradeName, setNewTradeName] = useState('');
  const [newTradeFeatured, setNewTradeFeatured] = useState(false);

  const notify = (text: string) => setToast(text);

  const handleAddGov = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGovName.trim()) return;
    await dataAdapter.upsertGovernorate({
      name: newGovName.trim(),
      is_active: true,
      sort_order: governorates.length + 1,
    });
    setNewGovName('');
    notify('تمت إضافة المحافظة.');
    await onRefresh();
  };

  const handleAddDist = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetGov = newDistGovId || governorates[0]?.id;
    if (!targetGov || !newDistName.trim()) return;
    await dataAdapter.upsertDistrict({
      governorate_id: targetGov,
      name: newDistName.trim(),
      is_active: true,
      sort_order: districts.length + 1,
    });
    setNewDistName('');
    notify('تمت إضافة المديرية.');
    await onRefresh();
  };

  const handleAddCat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await dataAdapter.upsertTradeCategory({
      name: newCatName.trim(),
      sort_order: categories.length + 1,
    });
    setNewCatName('');
    notify('تمت إضافة مجموعة المهن.');
    await onRefresh();
  };

  const handleAddTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCat = newTradeCatId || categories[0]?.id;
    if (!targetCat || !newTradeName.trim()) return;
    await dataAdapter.upsertTrade({
      category_id: targetCat,
      name: newTradeName.trim(),
      is_featured: newTradeFeatured,
      is_active: true,
      sort_order: trades.length + 1,
    });
    setNewTradeName('');
    setNewTradeFeatured(false);
    notify('تمت إضافة المهنة.');
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          {toast}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setSubTab('locations')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-black transition ${
            subTab === 'locations'
              ? 'bg-[var(--brand-primary)] text-white'
              : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <MapPin className="h-4 w-4 text-[var(--brand-accent)]" />
          <span>المحافظات والمديريات</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('trades')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-black transition ${
            subTab === 'trades'
              ? 'bg-[var(--brand-primary)] text-white'
              : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <Wrench className="h-4 w-4 text-[var(--brand-accent)]" />
          <span>المجموعات والمهن</span>
        </button>
      </div>

      {subTab === 'locations' ? (
        <div className="space-y-4">
          {/* المحافظات */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)]">
            <h3 className="text-sm font-black text-[var(--text-primary)]">المحافظات</h3>
            <form onSubmit={handleAddGov} className="flex gap-2">
              <input
                type="text"
                value={newGovName}
                onChange={(e) => setNewGovName(e.target.value)}
                placeholder="اسم محافظة جديدة (مثال: عدن، تعز، إب)"
                className="flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--brand-accent)] px-3.5 py-2 font-black text-white"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة</span>
              </button>
            </form>
            <div className="space-y-2">
              {governorates.map((g) => (
                <div
                  key={g.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2"
                >
                  <span className="font-bold text-[var(--text-primary)]">
                    #{g.sort_order} — {g.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await dataAdapter.upsertGovernorate({ ...g, sort_order: Math.max(1, g.sort_order - 1) });
                        await onRefresh();
                      }}
                      className="rounded-lg border border-[var(--border-soft)] bg-[var(--surface-card)] px-2 py-1 text-[10px] font-bold"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await dataAdapter.upsertGovernorate({ ...g, sort_order: g.sort_order + 1 });
                        await onRefresh();
                      }}
                      className="rounded-lg border border-[var(--border-soft)] bg-[var(--surface-card)] px-2 py-1 text-[10px] font-bold"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await dataAdapter.upsertGovernorate({ ...g, is_active: !g.is_active });
                        await onRefresh();
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black ${
                        g.is_active
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {g.is_active ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      <span>{g.is_active ? 'ظاهرة' : 'مخفية'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* المديريات */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)]">
            <h3 className="text-sm font-black text-[var(--text-primary)]">المديريات</h3>
            <form onSubmit={handleAddDist} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <select
                value={newDistGovId || governorates[0]?.id || ''}
                onChange={(e) => setNewDistGovId(e.target.value)}
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 outline-none"
              >
                {governorates.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
              <input
                type="text"
                value={newDistName}
                onChange={(e) => setNewDistName(e.target.value)}
                placeholder="اسم المديرية الجديدة"
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--brand-accent)] px-3.5 py-2 font-black text-white"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة مديرية</span>
              </button>
            </form>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {districts.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2"
                >
                  <span className="truncate font-bold text-[var(--text-primary)]">
                    #{d.sort_order} {d.name}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await dataAdapter.upsertDistrict({ ...d, is_active: !d.is_active });
                      await onRefresh();
                    }}
                    className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-black ${
                      d.is_active
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {d.is_active ? 'ظاهرة' : 'مخفية'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          {/* مجموعات المهن */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)]">
            <h3 className="text-sm font-black text-[var(--text-primary)]">مجموعات المهن</h3>
            <form onSubmit={handleAddCat} className="flex gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="اسم مجموعة مهن جديدة"
                className="flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--brand-accent)] px-3.5 py-2 font-black text-white"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة</span>
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <span
                  key={c.id}
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-1.5 font-bold text-[var(--text-primary)]"
                >
                  #{c.sort_order} {c.name}
                </span>
              ))}
            </div>
          </section>

          {/* المهن الفردية */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)]">
            <h3 className="text-sm font-black text-[var(--text-primary)]">
              المهن الفردية (النجمة الذهبية تظهر بالشبكة الرئيسية 3×3)
            </h3>
            <form onSubmit={handleAddTrade} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <select
                value={newTradeCatId || categories[0]?.id || ''}
                onChange={(e) => setNewTradeCatId(e.target.value)}
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 outline-none sm:col-span-3"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <input
                type="text"
                value={newTradeName}
                onChange={(e) => setNewTradeName(e.target.value)}
                placeholder="اسم المهنة الجديدة"
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 outline-none sm:col-span-5"
              />
              <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2 py-2 font-bold sm:col-span-2">
                <input
                  type="checkbox"
                  checked={newTradeFeatured}
                  onChange={(e) => setNewTradeFeatured(e.target.checked)}
                />
                <span>مميزة</span>
              </label>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--brand-accent)] px-3 py-2 font-black text-white sm:col-span-2"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة</span>
              </button>
            </form>

            <div className="space-y-1.5">
              {trades.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2"
                >
                  <span className="font-bold text-[var(--text-primary)]">
                    #{t.sort_order} {t.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await dataAdapter.upsertTrade({ ...t, is_featured: !t.is_featured });
                        await onRefresh();
                      }}
                      title="إظهار/إخفاء من شبكة الصفحة الرئيسية"
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black ${
                        t.is_featured
                          ? 'bg-[var(--brand-accent)] text-white'
                          : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <Star className={`h-3 w-3 ${t.is_featured ? 'fill-current' : ''}`} />
                      <span>مميزة</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await dataAdapter.upsertTrade({ ...t, is_active: !t.is_active });
                        await onRefresh();
                      }}
                      className={`rounded-lg px-2 py-1 text-[10px] font-black ${
                        t.is_active
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {t.is_active ? 'مفعّلة' : 'مخفية'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
