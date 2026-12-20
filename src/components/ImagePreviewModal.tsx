import { X } from 'lucide-react';

interface ImagePreviewModalProps {
  src: string | null;
  title?: string;
  onClose: () => void;
}

export function ImagePreviewModal({ src, title, onClose }: ImagePreviewModalProps) {
  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3 text-white">
          <span className="text-sm font-bold">{title || 'معاينة الصورة'}</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-300 transition hover:bg-slate-800 hover:text-white"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex max-h-[80vh] items-center justify-center bg-slate-950 p-3">
          <img
            src={src}
            alt={title || 'صورة مرفقة'}
            className="max-h-[75vh] w-auto rounded-lg object-contain"
          />
        </div>
      </div>
    </div>
  );
}
