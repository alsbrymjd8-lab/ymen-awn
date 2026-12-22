# منصة وتطبيق «عون» — خدمات الأعمال اليدوية والصيانة في اليمن

تطبيق ويب عربي (**RTL / PWA**) جاهز للعمل على الويب وعلى أندرويد (**APK**) عبر **Capacitor**.

## البنية التقنية
- **الواجهة**: React 19 + Vite + TypeScript + Tailwind CSS + Lucide Icons + React Router.
- **طبقة البيانات**: محوّل موحّد (`src/services/dataService.ts`) يدعم العمل عبر **Supabase** عند توفر مفاتيح البيئة، ويتحول تلقائياً لوضع المعاينة المحلي (`IndexedDB`) عند غيابها.
- **البوابات المعزولة**: واجهة العميل، قسم مقدّمي الخدمة (`WorkerShell`)، بوابة المناديب (`AgentShell`)، ولوحة الإدارة (`AdminShell`) مع تقسيم الحزم عبر `React.lazy`.

## التشغيل المحلي
```bash
npm install
npm run dev
```

## المسارات الأساسية
- `/` : واجهة العميل الرئيسية.
- `/services` : دليل الفئات والمهن والبحث.
- `/order` : تقديم طلب خدمة جديد.
- `/my-orders` : متابعة الطلبات وتقييم الخدمة وإرسال سند الدفع.
- `/register-worker` : انضمام مقدّم خدمة جديد.
- `/worker/login` و `/worker` : حسابي المهني لمقدّم الخدمة.
- `/agent/login` و `/agent` : بوابة المناديب الميدانيين (مستقلة).
- `/admin/login` و `/admin` : لوحة الإدارة (مستقلة).

## الفحص والبناء
```bash
npm run lint
npx tsc -b --noEmit
npm run build
```

## بناء تطبيق أندرويد (APK)
- **تلقائياً عبر GitHub Actions**: يبني [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml) ملف `awn.apk` ويرفعه ضمن Releases (`latest`).
- **محلياً**:
```bash
npm run cap:sync
npm run android:build-apk
```
