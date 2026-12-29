import { createElement, useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Globe,
  MapPin,
  Pencil,
  Plus,
  Save,
  Search,
  Star,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { dataAdapter } from '../../services/dataService';
import { useAppFeedback } from '../../context/app-feedback-context';
import type { District, Governorate, Trade, TradeCategory } from '../../types';
import {
  findExactNormalizedTradeMatch,
  findSimilarTrades,
  normalizeArabic,
} from '../../utils/arabicSearch';
import { CATEGORY_ICON_OPTIONS, getCategoryIconByName } from '../../utils/tradeIcons';

interface CatalogTabProps {
  governorates: Governorate[];
  districts: District[];
  categories: TradeCategory[];
  trades: Trade[];
  onRefresh: () => Promise<void>;
}

function parseKeywords(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[،,\n]+/)
        .map((k) => k.trim())
        .filter(Boolean)
    )
  );
}

interface IconPickerProps {
  value: string;
  onChange: (name: string) => void;
}

function CategoryIconGlyph({
  iconName,
  fallbackName,
  className = 'h-4 w-4',
}: {
  iconName?: string | null;
  fallbackName?: string;
  className?: string;
}) {
  return createElement(getCategoryIconByName(iconName, fallbackName), {
    className,
  });
}

function CategoryIconPicker({ value, onChange }: IconPickerProps) {
  return (
    <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-7">
      {CATEGORY_ICON_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.name;
        return (
          <button
            key={opt.name}
            type="button"
            title={opt.label}
            aria-label={opt.label}
            aria-pressed={active}
            onClick={() => onChange(opt.name)}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-[9px] font-bold transition ${
              active
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white shadow-xs'
                : 'border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)]/45 hover:text-[var(--text-primary)]'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="max-w-full truncate">{opt.label.split(' ')[0]}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CatalogTab({
  governorates,
  districts,
  categories,
  trades,
  onRefresh,
}: CatalogTabProps) {
  const [subTab, setSubTab] = useState<'locations' | 'trades'>('trades');
  const { showAlert, showToast } = useAppFeedback();
  const [toast, setToastRaw] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const setToast = useCallback(
    (next: { type: 'ok' | 'err'; text: string } | null) => {
      setToastRaw(next);
      if (!next?.text) return;
      if (next.type === 'err') showAlert(next.text);
      else showToast(next.text);
    },
    [showAlert, showToast]
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Location add forms
  const [newGovName, setNewGovName] = useState('');
  const [newDistGovId, setNewDistGovId] = useState(governorates[0]?.id ?? '');
  const [newDistName, setNewDistName] = useState('');

  // Category add form
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('briefcase');
  const [newCatSort, setNewCatSort] = useState(String(categories.length + 1));
  const [newCatActive, setNewCatActive] = useState(true);
  const [newCatRemote, setNewCatRemote] = useState(false);
  const [showNewCatIcons, setShowNewCatIcons] = useState(false);

  // Category edit & safe delete state
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatIcon, setEditCatIcon] = useState('briefcase');
  const [editCatSort, setEditCatSort] = useState('1');
  const [editCatActive, setEditCatActive] = useState(true);
  const [editCatRemote, setEditCatRemote] = useState(false);
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);

  // Trade add form
  const [newTradeCatId, setNewTradeCatId] = useState(categories[0]?.id ?? '');
  const [newTradeName, setNewTradeName] = useState('');
  const [newTradeKeywords, setNewTradeKeywords] = useState('');
  const [newTradeSort, setNewTradeSort] = useState('');
  const [newTradeFeatured, setNewTradeFeatured] = useState(false);
  const [newTradeRemote, setNewTradeRemote] = useState(false);

  // Trade filter & edit state
  const [tradeCatFilter, setTradeCatFilter] = useState('all');
  const [tradeQuery, setTradeQuery] = useState('');
  const [editingTradeId, setEditingTradeId] = useState<string | null>(null);
  const [editTradeCatId, setEditTradeCatId] = useState('');
  const [editTradeName, setEditTradeName] = useState('');
  const [editTradeKeywords, setEditTradeKeywords] = useState('');
  const [editTradeSort, setEditTradeSort] = useState('1');
  const [editTradeFeatured, setEditTradeFeatured] = useState(false);
  const [editTradeActive, setEditTradeActive] = useState(true);
  const [editTradeRemote, setEditTradeRemote] = useState(false);

  const notifyOk = (text: string) => setToast({ type: 'ok', text });
  const notifyErr = (text: string) => setToast({ type: 'err', text });

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sort_order - b.sort_order),
    [categories]
  );

  // Live duplicate / similarity checks for NEW trade
  const newTradeExactDup = useMemo(
    () => findExactNormalizedTradeMatch(newTradeName, trades),
    [newTradeName, trades]
  );
  const newTradeSimilar = useMemo(() => {
    if (newTradeExactDup) return [];
    return findSimilarTrades(newTradeName, trades, 3);
  }, [newTradeName, newTradeExactDup, trades]);

  // Live duplicate / similarity checks for EDIT trade
  const editTradeExactDup = useMemo(
    () =>
      editingTradeId
        ? findExactNormalizedTradeMatch(editTradeName, trades, editingTradeId)
        : undefined,
    [editingTradeId, editTradeName, trades]
  );
  const editTradeSimilar = useMemo(() => {
    if (!editingTradeId || editTradeExactDup) return [];
    return findSimilarTrades(
      editTradeName,
      trades.filter((t) => t.id !== editingTradeId),
      3
    );
  }, [editingTradeId, editTradeName, editTradeExactDup, trades]);

  const filteredTrades = useMemo(() => {
    const qNorm = normalizeArabic(tradeQuery);
    return [...trades]
      .filter((t) => {
        if (tradeCatFilter !== 'all' && t.category_id !== tradeCatFilter) return false;
        if (!qNorm) return true;
        const nameNorm = normalizeArabic(t.name);
        const catNameNorm = normalizeArabic(categoryMap.get(t.category_id)?.name ?? '');
        const kwNorm = (t.search_keywords ?? []).map(normalizeArabic).join(' ');
        return (
          nameNorm.includes(qNorm) ||
          catNameNorm.includes(qNorm) ||
          kwNorm.includes(qNorm)
        );
      })
      .sort((a, b) => {
        const ca = categoryMap.get(a.category_id)?.sort_order ?? 999;
        const cb = categoryMap.get(b.category_id)?.sort_order ?? 999;
        if (ca !== cb) return ca - cb;
        return a.sort_order - b.sort_order;
      });
  }, [trades, tradeCatFilter, tradeQuery, categoryMap]);

  // ---------------- Locations Handlers ----------------
  const handleAddGov = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGovName.trim()) return;
    try {
      await dataAdapter.upsertGovernorate({
        name: newGovName.trim(),
        is_active: true,
        sort_order: governorates.length + 1,
      });
      setNewGovName('');
      notifyOk('تمت إضافة المحافظة.');
      await onRefresh();
    } catch (err) {
      notifyErr(err instanceof Error ? err.message : 'تعذّر إضافة المحافظة.');
    }
  };

  const handleAddDist = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetGov = newDistGovId || governorates[0]?.id;
    if (!targetGov || !newDistName.trim()) return;
    try {
      await dataAdapter.upsertDistrict({
        governorate_id: targetGov,
        name: newDistName.trim(),
        is_active: true,
        sort_order: districts.length + 1,
      });
      setNewDistName('');
      notifyOk('تمت إضافة المديرية.');
      await onRefresh();
    } catch (err) {
      notifyErr(err instanceof Error ? err.message : 'تعذّر إضافة المديرية.');
    }
  };

  // ---------------- Categories Handlers ----------------
  const handleAddCat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const dupCat = categories.find(
      (c) => normalizeArabic(c.name) === normalizeArabic(trimmed)
    );
    if (dupCat) {
      notifyErr(`توجد فئة مطابقة بالفعل باسم «${dupCat.name}».`);
      return;
    }

    setBusyKey('add-cat');
    try {
      const sortNum = Number.parseInt(newCatSort, 10);
      await dataAdapter.upsertTradeCategory({
        name: trimmed,
        icon_name: newCatIcon || 'briefcase',
        is_remote_allowed: newCatRemote,
        is_active: newCatActive,
        sort_order: Number.isFinite(sortNum) && sortNum > 0 ? sortNum : categories.length + 1,
      });
      setNewCatName('');
      setNewCatIcon('briefcase');
      setNewCatSort(String(categories.length + 2));
      setNewCatActive(true);
      setNewCatRemote(false);
      setShowNewCatIcons(false);
      notifyOk('تمت إضافة الفئة الجديدة بنجاح وتظهر الآن في جميع الصفحات.');
      await onRefresh();
    } catch (err) {
      notifyErr(err instanceof Error ? err.message : 'تعذّر إضافة الفئة.');
    } finally {
      setBusyKey(null);
    }
  };

  const startEditCategory = (cat: TradeCategory) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatIcon(cat.icon_name || 'briefcase');
    setEditCatSort(String(cat.sort_order));
    setEditCatActive(cat.is_active !== false);
    setEditCatRemote(Boolean(cat.is_remote_allowed));
    setConfirmDeleteCatId(null);
  };

  const handleSaveCategory = async (cat: TradeCategory) => {
    const trimmed = editCatName.trim();
    if (!trimmed) {
      notifyErr('يرجى إدخال اسم الفئة.');
      return;
    }
    const dupCat = categories.find(
      (c) => c.id !== cat.id && normalizeArabic(c.name) === normalizeArabic(trimmed)
    );
    if (dupCat) {
      notifyErr(`توجد فئة أخرى بنفس الاسم: «${dupCat.name}».`);
      return;
    }

    setBusyKey(`cat-${cat.id}`);
    try {
      const sortNum = Number.parseInt(editCatSort, 10);
      await dataAdapter.upsertTradeCategory({
        id: cat.id,
        name: trimmed,
        icon_name: editCatIcon || 'briefcase',
        is_remote_allowed: editCatRemote,
        is_active: editCatActive,
        sort_order: Number.isFinite(sortNum) && sortNum > 0 ? sortNum : cat.sort_order,
      });
      setEditingCatId(null);
      notifyOk(`تم تحديث الفئة «${trimmed}».`);
      await onRefresh();
    } catch (err) {
      notifyErr(err instanceof Error ? err.message : 'تعذّر تحديث الفئة.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteCategory = async (cat: TradeCategory) => {
    setBusyKey(`del-cat-${cat.id}`);
    try {
      await dataAdapter.deleteTradeCategory(cat.id);
      setConfirmDeleteCatId(null);
      if (newTradeCatId === cat.id) {
        const nextCat = categories.find((c) => c.id !== cat.id);
        setNewTradeCatId(nextCat?.id ?? '');
      }
      if (tradeCatFilter === cat.id) {
        setTradeCatFilter('all');
      }
      notifyOk(`تم حذف الفئة «${cat.name}» بأمان.`);
      await onRefresh();
    } catch (err) {
      notifyErr(err instanceof Error ? err.message : 'تعذّر حذف الفئة.');
    } finally {
      setBusyKey(null);
    }
  };

  // ---------------- Trades Handlers ----------------
  const handleAddTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCat = newTradeCatId || sortedCategories[0]?.id;
    const trimmed = newTradeName.trim();
    if (!targetCat || !trimmed) return;
    if (newTradeExactDup) {
      notifyErr(
        `لا يمكن إضافة مهنة مكررة — توجد بالفعل مهنة مطابقة باسم «${newTradeExactDup.name}».`
      );
      return;
    }

    setBusyKey('add-trade');
    try {
      const catTradesCount = trades.filter((t) => t.category_id === targetCat).length;
      const sortNum = Number.parseInt(newTradeSort, 10);
      await dataAdapter.upsertTrade({
        category_id: targetCat,
        name: trimmed,
        search_keywords: parseKeywords(newTradeKeywords),
        is_remote_allowed: newTradeRemote,
        is_featured: newTradeFeatured,
        is_active: true,
        sort_order: Number.isFinite(sortNum) && sortNum > 0 ? sortNum : catTradesCount + 1,
      });
      setNewTradeName('');
      setNewTradeKeywords('');
      setNewTradeSort('');
      setNewTradeFeatured(false);
      setNewTradeRemote(false);
      notifyOk(`تمت إضافة المهنة «${trimmed}» وتظهر الآن في البحث والقوائم.`);
      await onRefresh();
    } catch (err) {
      notifyErr(err instanceof Error ? err.message : 'تعذّر إضافة المهنة.');
    } finally {
      setBusyKey(null);
    }
  };

  const startEditTrade = (t: Trade) => {
    setEditingTradeId(t.id);
    setEditTradeCatId(t.category_id);
    setEditTradeName(t.name);
    setEditTradeKeywords((t.search_keywords ?? []).join('، '));
    setEditTradeSort(String(t.sort_order));
    setEditTradeFeatured(t.is_featured);
    setEditTradeActive(t.is_active !== false);
    setEditTradeRemote(Boolean(t.is_remote_allowed));
  };

  const handleSaveTrade = async (t: Trade) => {
    const trimmed = editTradeName.trim();
    if (!trimmed) {
      notifyErr('يرجى إدخال اسم المهنة.');
      return;
    }
    if (editTradeExactDup) {
      notifyErr(`يوجد تعارض مع مهنة أخرى بنفس الاسم: «${editTradeExactDup.name}».`);
      return;
    }

    setBusyKey(`trade-${t.id}`);
    try {
      const sortNum = Number.parseInt(editTradeSort, 10);
      await dataAdapter.upsertTrade({
        id: t.id,
        category_id: editTradeCatId || t.category_id,
        name: trimmed,
        search_keywords: parseKeywords(editTradeKeywords),
        is_remote_allowed: editTradeRemote,
        is_featured: editTradeFeatured,
        is_active: editTradeActive,
        sort_order: Number.isFinite(sortNum) && sortNum > 0 ? sortNum : t.sort_order,
      });
      setEditingTradeId(null);
      notifyOk(`تم تحديث المهنة «${trimmed}».`);
      await onRefresh();
    } catch (err) {
      notifyErr(err instanceof Error ? err.message : 'تعذّر تحديث المهنة.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div
          role={toast.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs font-bold ${
            toast.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] text-[var(--brand-emergency)]'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="إغلاق التنبيه"
            className="rounded-lg p-0.5 opacity-80 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setSubTab('trades')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-black transition ${
            subTab === 'trades'
              ? 'bg-[var(--brand-primary)] text-white'
              : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <Wrench className="h-4 w-4" />
          <span>الفئات والمهن ({categories.length} / {trades.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('locations')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-black transition ${
            subTab === 'locations'
              ? 'bg-[var(--brand-primary)] text-white'
              : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <MapPin className="h-4 w-4" />
          <span>المحافظات والمديريات</span>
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
                        await dataAdapter.upsertGovernorate({
                          ...g,
                          sort_order: Math.max(1, g.sort_order - 1),
                        });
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
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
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
          {/* 1) إدارة الفئات (trade_categories) */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-[var(--text-primary)]">
                  إدارة الفئات الرئيسية ({sortedCategories.length})
                </h3>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  أضف أو عدّل الاسم والأيقونة والترتيب، أو أخفِ الفئة مؤقتاً. لا تُحذف فئة بها مهن نشطة قبل نقلها أو إخفائها.
                </p>
              </div>
            </div>

            {/* نموذج إضافة فئة جديدة */}
            <form
              onSubmit={handleAddCat}
              className="space-y-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)]/70 p-3"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="اسم فئة جديدة (مثال: الصيانة الإلكترونية)"
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 font-bold outline-none focus:border-[var(--brand-primary)] sm:col-span-5"
                />
                <input
                  type="number"
                  min={1}
                  value={newCatSort}
                  onChange={(e) => setNewCatSort(e.target.value)}
                  placeholder="الترتيب"
                  aria-label="ترتيب العرض"
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 font-bold outline-none sm:col-span-2"
                />
                <button
                  type="button"
                  onClick={() => setShowNewCatIcons((p) => !p)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-2 font-bold text-[var(--text-primary)] hover:border-[var(--brand-primary)]/45 sm:col-span-2"
                >
                  <CategoryIconGlyph
                    iconName={newCatIcon}
                    className="h-4 w-4 text-[var(--brand-primary)]"
                  />
                  <span>أيقونة</span>
                </button>
                <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2 py-2 font-bold sm:col-span-1">
                  <input
                    type="checkbox"
                    checked={newCatActive}
                    onChange={(e) => setNewCatActive(e.target.checked)}
                    className="accent-[#D6192C]"
                  />
                  <span className="sm:hidden">مفعّلة</span>
                </label>
                <button
                  type="submit"
                  disabled={busyKey === 'add-cat' || !newCatName.trim()}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-50 sm:col-span-2"
                >
                  <Plus className="h-4 w-4" />
                  <span>إضافة فئة</span>
                </button>
              </div>

              {showNewCatIcons && (
                <div className="pt-1">
                  <p className="mb-1.5 text-[11px] font-bold text-[var(--text-secondary)]">
                    اختر أيقونة الفئة:
                  </p>
                  <CategoryIconPicker value={newCatIcon} onChange={setNewCatIcon} />
                </div>
              )}

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={newCatRemote}
                  onChange={(e) => setNewCatRemote(e.target.checked)}
                  className="accent-indigo-600"
                />
                <Globe className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>فئة متاحة عن بُعد (is_remote_allowed)</span>
              </label>
            </form>

            {/* قائمة الفئات */}
            <div className="space-y-2">
              {sortedCategories.map((cat) => {
                const CatIcon = getCategoryIconByName(cat.icon_name, cat.name);
                const catTrades = trades.filter((t) => t.category_id === cat.id);
                const activeCount = catTrades.filter((t) => t.is_active !== false).length;
                const isEditing = editingCatId === cat.id;
                const isConfirmDelete = confirmDeleteCatId === cat.id;

                return (
                  <div
                    key={cat.id}
                    className={`rounded-2xl border p-3 transition ${
                      cat.is_active !== false
                        ? 'border-[var(--border-soft)] bg-[var(--surface-bg)]'
                        : 'border-rose-500/25 bg-rose-500/5'
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                          <input
                            type="text"
                            value={editCatName}
                            onChange={(e) => setEditCatName(e.target.value)}
                            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 font-bold outline-none focus:border-[var(--brand-primary)] sm:col-span-6"
                          />
                          <input
                            type="number"
                            min={1}
                            value={editCatSort}
                            onChange={(e) => setEditCatSort(e.target.value)}
                            aria-label="ترتيب الفئة"
                            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 font-bold outline-none sm:col-span-3"
                          />
                          <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-2 font-bold sm:col-span-3">
                            <input
                              type="checkbox"
                              checked={editCatActive}
                              onChange={(e) => setEditCatActive(e.target.checked)}
                              className="accent-[#D6192C]"
                            />
                            <span>ظاهرة للجميع</span>
                          </label>
                        </div>

                        <div>
                          <p className="mb-1.5 text-[11px] font-bold text-[var(--text-secondary)]">
                            اختر أيقونة الفئة:
                          </p>
                          <CategoryIconPicker value={editCatIcon} onChange={setEditCatIcon} />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-[var(--text-primary)]">
                            <input
                              type="checkbox"
                              checked={editCatRemote}
                              onChange={(e) => setEditCatRemote(e.target.checked)}
                              className="accent-indigo-600"
                            />
                            <Globe className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                            <span>متاحة عن بُعد</span>
                          </label>
                          <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3.5 py-1.5 font-bold text-[var(--text-secondary)]"
                          >
                            إلغاء
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `cat-${cat.id}`}
                            onClick={() => void handleSaveCategory(cat)}
                            className="inline-flex items-center gap-1 rounded-xl bg-[var(--brand-primary)] px-4 py-1.5 font-black text-white disabled:opacity-50"
                          >
                            <Save className="h-3.5 w-3.5" />
                            <span>حفظ التعديل</span>
                          </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="icon-3d-badge inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
                              <CatIcon className="h-4.5 w-4.5" />
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-black text-[var(--text-primary)]">
                                  #{cat.sort_order} {cat.name}
                                </span>
                                <span className="rounded-lg bg-[var(--surface-card)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                                  {activeCount} نشطة / {catTrades.length} إجمالي
                                </span>
                                {cat.is_remote_allowed && (
                                  <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/15 px-2 py-0.5 text-[10px] font-black text-indigo-700 dark:text-indigo-300">
                                    <Globe className="h-3 w-3" />
                                    <span>عن بُعد</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              title="تحريك لأعلى"
                              onClick={async () => {
                                await dataAdapter.upsertTradeCategory({
                                  ...cat,
                                  sort_order: Math.max(1, cat.sort_order - 1),
                                });
                                await onRefresh();
                              }}
                              className="rounded-lg border border-[var(--border-soft)] bg-[var(--surface-card)] px-2 py-1 text-[10px] font-bold"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              title="تحريك لأسفل"
                              onClick={async () => {
                                await dataAdapter.upsertTradeCategory({
                                  ...cat,
                                  sort_order: cat.sort_order + 1,
                                });
                                await onRefresh();
                              }}
                              className="rounded-lg border border-[var(--border-soft)] bg-[var(--surface-card)] px-2 py-1 text-[10px] font-bold"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditCategory(cat)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-1 text-[10px] font-bold text-[var(--text-primary)] hover:border-[var(--brand-primary)]/50"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>تعديل</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await dataAdapter.upsertTradeCategory({
                                  ...cat,
                                  is_active: cat.is_active === false,
                                });
                                notifyOk(
                                  cat.is_active === false
                                    ? `تم إظهار الفئة «${cat.name}».`
                                    : `تم إخفاء الفئة «${cat.name}» من القوائم العامة.`
                                );
                                await onRefresh();
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black ${
                                cat.is_active !== false
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {cat.is_active !== false ? (
                                <Eye className="h-3 w-3" />
                              ) : (
                                <EyeOff className="h-3 w-3" />
                              )}
                              <span>{cat.is_active !== false ? 'ظاهرة' : 'مخفية'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (activeCount > 0) {
                                  notifyErr(
                                    `لا يمكن حذف الفئة «${cat.name}» لأنها تحتوي على ${activeCount} مهنة نشطة. انقل المهن لفئة أخرى أو أخفِها أولاً.`
                                  );
                                  return;
                                }
                                setConfirmDeleteCatId(isConfirmDelete ? null : cat.id);
                              }}
                              title="حذف الفئة"
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                                activeCount > 0
                                  ? 'border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)] opacity-60'
                                  : 'border-rose-500/35 bg-rose-500/10 text-rose-700 hover:bg-rose-600 hover:text-white dark:text-rose-300'
                              }`}
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>حذف</span>
                            </button>
                          </div>
                        </div>

                        {isConfirmDelete && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                            <span>
                              تأكيد حذف الفئة «{cat.name}» نهائياً؟
                              {catTrades.length > 0
                                ? ` (تحتوي على ${catTrades.length} مهنة مخفية غير مرتبطة بطلبات)`
                                : ''}
                            </span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCatId(null)}
                                className="rounded-lg border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-1 text-[10px] text-[var(--text-primary)]"
                              >
                                إلغاء
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === `del-cat-${cat.id}`}
                                onClick={() => void handleDeleteCategory(cat)}
                                className="rounded-lg bg-rose-600 px-2.5 py-1 text-[10px] font-black text-white disabled:opacity-50"
                              >
                                تأكيد الحذف
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 2) إدارة المهن الفردية (trades) */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)] sm:p-5">
            <div>
              <h3 className="text-sm font-black text-[var(--text-primary)]">
                إدارة المهن والخدمات ({trades.length})
              </h3>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                النجمة الذهبية/القرمزية تُظهر المهنة ضمن شبكة «الخدمات الأكثر طلباً» 3×3 في الصفحة الرئيسية.
              </p>
            </div>

            {/* نموذج إضافة مهنة جديدة مع كشف التكرار والتشابه */}
            <form
              onSubmit={handleAddTrade}
              className="space-y-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)]/70 p-3"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <select
                  value={newTradeCatId || sortedCategories[0]?.id || ''}
                  onChange={(e) => setNewTradeCatId(e.target.value)}
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 font-bold outline-none sm:col-span-4"
                >
                  {sortedCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.is_active === false ? ' (مخفية)' : ''}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newTradeName}
                  onChange={(e) => setNewTradeName(e.target.value)}
                  placeholder="اسم المهنة الجديدة (مثال: مصوّر درون)"
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 font-bold outline-none focus:border-[var(--brand-primary)] sm:col-span-5"
                />
                <input
                  type="number"
                  min={1}
                  value={newTradeSort}
                  onChange={(e) => setNewTradeSort(e.target.value)}
                  placeholder="ترتيب"
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 font-bold outline-none sm:col-span-3"
                />
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={newTradeKeywords}
                  onChange={(e) => setNewTradeKeywords(e.target.value)}
                  placeholder="مرادفات وكلمات البحث مفصولة بفاصلة (مثال: دهان، بوية، رنج)"
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 outline-none focus:border-[var(--brand-primary)] sm:col-span-8"
                />
                <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2 py-2 font-bold sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={newTradeFeatured}
                    onChange={(e) => setNewTradeFeatured(e.target.checked)}
                    className="accent-[#D6192C]"
                  />
                  <span>مميزة بالرئيسية</span>
                </label>
                <button
                  type="submit"
                  disabled={busyKey === 'add-trade' || !newTradeName.trim() || Boolean(newTradeExactDup)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--brand-primary)] px-3 py-2 font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-50 sm:col-span-2"
                >
                  <Plus className="h-4 w-4" />
                  <span>إضافة مهنة</span>
                </button>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={newTradeRemote}
                  onChange={(e) => setNewTradeRemote(e.target.checked)}
                  className="accent-indigo-600"
                />
                <Globe className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>مهنة متاحة عن بُعد (is_remote_allowed — مثال: اتركها مطفأة للمهن الميدانية)</span>
              </label>

              {/* تنبيه التكرار التام أو المهن المشابهة */}
              {newTradeExactDup && (
                <div className="flex items-start gap-2 rounded-xl border border-[var(--brand-emergency)]/40 bg-[var(--brand-emergency-soft)] px-3 py-2 text-[11px] font-bold text-[var(--brand-emergency)]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    توجد مهنة مطابقة تماماً بعد التطبيع العربي: «{newTradeExactDup.name}». تم منع التكرار تلقائياً.
                  </span>
                </div>
              )}

              {!newTradeExactDup && newTradeSimilar.length > 0 && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px]">
                  <p className="font-black text-amber-800 dark:text-amber-200">
                    تنبيه: توجد مهن قريبة أو مشابهة موجودة بالفعل:
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {newTradeSimilar.map((sim) => (
                      <span
                        key={sim.id}
                        className="rounded-lg bg-[var(--surface-card)] px-2 py-0.5 font-bold text-[var(--text-primary)]"
                      >
                        {sim.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </form>

            {/* فلاتر عرض المهن في لوحة الإدارة */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <div className="relative sm:col-span-7">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  type="search"
                  value={tradeQuery}
                  onChange={(e) => setTradeQuery(e.target.value)}
                  placeholder="ابحث في المهن أو الكلمات المفتاحية..."
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-2 pl-3 pr-9 outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
              <select
                value={tradeCatFilter}
                onChange={(e) => setTradeCatFilter(e.target.value)}
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 font-bold outline-none sm:col-span-5"
              >
                <option value="all">كل الفئات ({trades.length})</option>
                {sortedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({trades.filter((t) => t.category_id === c.id).length})
                  </option>
                ))}
              </select>
            </div>

            {/* قائمة المهن */}
            <div className="space-y-2">
              {filteredTrades.map((t) => {
                const cat = categoryMap.get(t.category_id);
                const isEditing = editingTradeId === t.id;

                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl border px-3 py-2.5 transition ${
                      t.is_active !== false
                        ? 'border-[var(--border-soft)] bg-[var(--surface-bg)]'
                        : 'border-rose-500/25 bg-rose-500/5'
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                          <select
                            value={editTradeCatId}
                            onChange={(e) => setEditTradeCatId(e.target.value)}
                            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-2 font-bold outline-none sm:col-span-4"
                          >
                            {sortedCategories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                                {c.is_active === false ? ' (مخفية)' : ''}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={editTradeName}
                            onChange={(e) => setEditTradeName(e.target.value)}
                            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 font-bold outline-none focus:border-[var(--brand-primary)] sm:col-span-6"
                          />
                          <input
                            type="number"
                            min={1}
                            value={editTradeSort}
                            onChange={(e) => setEditTradeSort(e.target.value)}
                            aria-label="ترتيب المهنة"
                            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-2 font-bold outline-none sm:col-span-2"
                          />
                        </div>

                        <input
                          type="text"
                          value={editTradeKeywords}
                          onChange={(e) => setEditTradeKeywords(e.target.value)}
                          placeholder="كلمات ومرادفات البحث مفصولة بفاصلة (مثال: دهان، بوية، رنج)"
                          className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 outline-none focus:border-[var(--brand-primary)]"
                        />

                        {editTradeExactDup && (
                          <p className="text-[11px] font-bold text-[var(--brand-emergency)]">
                            يوجد تعارض مع مهنة أخرى بنفس الاسم: «{editTradeExactDup.name}».
                          </p>
                        )}
                        {!editTradeExactDup && editTradeSimilar.length > 0 && (
                          <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                            مهن قريبة: {editTradeSimilar.map((s) => s.name).join('، ')}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-3">
                            <label className="inline-flex items-center gap-1.5 font-bold">
                              <input
                                type="checkbox"
                                checked={editTradeFeatured}
                                onChange={(e) => setEditTradeFeatured(e.target.checked)}
                                className="accent-[#D6192C]"
                              />
                              <span>مميزة بالرئيسية</span>
                            </label>
                            <label className="inline-flex items-center gap-1.5 font-bold">
                              <input
                                type="checkbox"
                                checked={editTradeActive}
                                onChange={(e) => setEditTradeActive(e.target.checked)}
                                className="accent-[#D6192C]"
                              />
                              <span>مفعّلة</span>
                            </label>
                            <label className="inline-flex items-center gap-1.5 font-bold">
                              <input
                                type="checkbox"
                                checked={editTradeRemote}
                                onChange={(e) => setEditTradeRemote(e.target.checked)}
                                className="accent-indigo-600"
                              />
                              <Globe className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                              <span>متاحة عن بُعد</span>
                            </label>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingTradeId(null)}
                              className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-1.5 font-bold text-[var(--text-secondary)]"
                            >
                              إلغاء
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `trade-${t.id}` || Boolean(editTradeExactDup)}
                              onClick={() => void handleSaveTrade(t)}
                              className="inline-flex items-center gap-1 rounded-xl bg-[var(--brand-primary)] px-3.5 py-1.5 font-black text-white disabled:opacity-50"
                            >
                              <Save className="h-3.5 w-3.5" />
                              <span>حفظ</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-black text-[var(--text-primary)]">
                              #{t.sort_order} {t.name}
                            </span>
                            {cat && (
                              <span className="rounded-lg bg-[var(--surface-card)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                                {cat.name}
                              </span>
                            )}
                            {t.is_remote_allowed && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/15 px-2 py-0.5 text-[10px] font-black text-indigo-700 dark:text-indigo-300">
                                <Globe className="h-3 w-3" />
                                <span>عن بُعد</span>
                              </span>
                            )}
                          </div>
                          {t.search_keywords && t.search_keywords.length > 0 && (
                            <p className="text-[10px] font-medium text-[var(--text-secondary)]">
                              مرادفات: {t.search_keywords.slice(0, 6).join(' • ')}
                              {t.search_keywords.length > 6 ? ` (+${t.search_keywords.length - 6})` : ''}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditTrade(t)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-1 text-[10px] font-bold text-[var(--text-primary)] hover:border-[var(--brand-primary)]/45"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>تعديل</span>
                          </button>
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
                    )}
                  </div>
                );
              })}

              {filteredTrades.length === 0 && (
                <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-6 text-center font-bold text-[var(--text-secondary)]">
                  لا توجد مهن مطابقة للبحث أو الفلتر الحالي.
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
