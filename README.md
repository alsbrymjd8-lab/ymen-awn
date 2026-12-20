# منصة يمن عون (Yemen Awn) - خدمات الأعمال اليدوية والصيانة والمقاولات في اليمن

تطبيق ويب متكامل (**Mobile-First PWA**) باللغة العربية (**RTL**) وجاهز للتحويل إلى تطبيق أندرويد (**APK**) عبر **Capacitor**.

## المعمارية
- **الواجهة**: React + Vite + TypeScript + Tailwind CSS + Lucide Icons + React Router.
- **البيانات المحلية**: يعمل التطبيق بالكامل محلياً عبر `localStorage` مع بيانات تجريبية أولية (5 عمال و3 طلبات).
- **طبقة البيانات الموحدة**: جميع عمليات القراءة والكتابة معزولة في [`src/services/dataService.ts`](src/services/dataService.ts) لتسهيل الربط مع Supabase لاحقاً دون تعديل مكونات الواجهة.

## التشغيل المحلي
```bash
npm install
npm run dev
```

## المسارات الرئيسية
- `/` : الصفحة الرئيسية (الترحيب، الأقسام، خطوات العمل، دعوة انضمام العمال).
- `/order` : نموذج طلب خدمة سريع بدون اشتراط تسجيل حساب.
- `/register-worker` : نموذج تسجيل عامل جديد.
- `/admin` : لوحة تحكم الإدارة (كلمة المرور التجريبية: `admin123`).

## تجهيز وبناء تطبيق الأندرويد (Capacitor APK)

### الخيار الأول: البناء التلقائي عبر GitHub Actions (بدون Android Studio)
تم إعداد ملف [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml).
عند رفع المشروع إلى GitHub على فرع `main` أو `master`:
1. يبني GitHub تطبيق الويب ويشغّل Gradle تلقائياً.
2. يرفع ملف `yemen-awn.apk` في تبويب **Actions** وفي **Releases (`latest`)**.
3. انسخ رابط التحميل المباشر من Release (`.../releases/latest/download/yemen-awn.apk`) وضعه في إعدادات المنصة داخل `/admin` وفي `DEFAULT_SETTINGS.apkDownloadUrl` في `src/data/seedData.ts`.

### الخيار الثاني: البناء المحلي عبر Android Studio
1. بناء ملفات الويب ومزامنة التعديلات مع مشروع الأندرويد:
   ```bash
   npm run cap:sync
   ```
2. فتح المشروع في Android Studio أو بناء ملف APK:
   ```bash
   npm run cap:open
   # أو لبناء نسخة الإصدار عبر Gradle:
   npm run android:build-apk
   ```
