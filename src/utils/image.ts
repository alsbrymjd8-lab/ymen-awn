const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const HEIC_EXT_RE = /\.(heic|heif)$/i;
const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const UNSUPPORTED_IMAGE_MSG =
  'يُرجى اختيار صورة JPG أو PNG أو WebP، أو التصوير مباشرةً من داخل التطبيق.';

export function isHeicOrHeifFile(file: Pick<File, 'type' | 'name'>): boolean {
  const type = (file.type || '').toLowerCase();
  return type === 'image/heic' || type === 'image/heif' || HEIC_EXT_RE.test(file.name || '');
}

/**
 * يتحقق من نوع الصورة وحجمها ثم يضغطها في المتصفح بصيغة JPEG خفيفة قبل الرفع أو الحفظ.
 */
export function compressImageToBase64(
  file: File,
  maxDimension = 900,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const normalizedType = (file.type || '').toLowerCase();
    if (isHeicOrHeifFile(file) || !ALLOWED_IMAGE_TYPES.has(normalizedType)) {
      reject(new Error(UNSUPPORTED_IMAGE_MSG));
      return;
    }

    if (file.size > MAX_RAW_IMAGE_BYTES) {
      reject(new Error('حجم الصورة كبير جداً (الحد الأقصى 10 ميجابايت).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('صيغة الصورة غير مدعومة'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذر معالجة الصورة'));
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
