import { useState } from 'react';
import { Loader2, X, XCircle } from 'lucide-react';

const PRESET_REASONS: ReadonlyArray<string> = [
  'صورة غير واضحة',
  'المبلغ ناقص',
  'الرقم المرجعي غير ظاهر',
  'لم يصل التحويل',
];

interface RejectReceiptModalProps {
  isOpen: boolean;
  orderCode: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
}

export function RejectReceiptModal({
  isOpen,
  orderCode,
  busy = false,
  onClose,
  onConfirm,
}: RejectReceiptModalProps) {
  const [selectedPreset, setSelectedPreset] = useState<string>(PRESET_REASONS[0]);
  const [extraNote, setExtraNote] = useState('');

  if (!isOpen) return null;

  const trimmedNote = extraNote.trim();
  const finalReason =
    selectedPreset && trimmedNote
      ? `${selectedPreset} — ${trimmedNote}`
      : selectedPreset || trimmedNote;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!finalReason || busy) return;
    await onConfirm(finalReason);
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reject-receipt-modal-title"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="animate-fade-up w-full max-w-md space-y-4 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 text-right shadow-[var(--shadow-float)]"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3
              id="reject-receipt-modal-title"
              className="text-base font-black text-[var(--text-primary)]"
            >
              رفض سند الدفع ({orderCode})
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              سيعود الطلب إلى حالة «تم التسعير» ليتمكن العميل من إعادة رفع صورة سند واضحة دون فقدان التسعيرة.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-xl p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-black text-[var(--text-primary)]">
            اختر سبباً جاهزاً بنقرة واحدة:
          </p>
          <div className="grid grid-cols-2 gap-2">
            {PRESET_REASONS.map((reason) => {
              const active = selectedPreset === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setSelectedPreset(active ? '' : reason)}
                  className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                    active
                      ? 'border-[var(--brand-emergency)] bg-[var(--brand-emergency)] text-white shadow-xs'
                      : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-primary)] hover:border-[var(--brand-emergency)]/50'
                  }`}
                >
                  {reason}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="reject-receipt-note"
            className="mb-1 block text-xs font-bold text-[var(--text-secondary)]"
          >
            ملاحظة إضافية للعميل (اختياري)
          </label>
          <textarea
            id="reject-receipt-note"
            rows={2}
            value={extraNote}
            onChange={(e) => setExtraNote(e.target.value)}
            placeholder="مثال: يرجى تصوير كامل إشعار التحويل مع وضوح الرقم المرجعي والمبلغ..."
            className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs outline-none focus:border-[var(--brand-emergency)]"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl border border-[var(--border-soft)] px-4 py-2.5 text-xs font-extrabold text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)]"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={busy || !finalReason}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-emergency)] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-emergency-hover)] disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <XCircle className="h-3.5 w-3.5" />
            )}
            <span>{busy ? 'جارٍ الرفض...' : 'تأكيد رفض السند'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
