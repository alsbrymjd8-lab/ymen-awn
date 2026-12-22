# دليل ربط Supabase لمنصة «عون» 2.0

هذا الدليل مخصص للمرحلة النهائية عند جاهزية ربط قاعدة البيانات الحقيقية. أثناء التطوير والاختبار يعمل التطبيق تلقائياً في **وضع المعاينة التجريبي** دون الحاجة لأي مفاتيح.

## 1) إنشاء المشروع
1. ادخل إلى [supabase.com](https://supabase.com) وأنشئ مشروعاً جديداً (اختر أقرب منطقة مثل `eu-central-1` أو `ap-south-1`).
2. احتفظ بكلمة مرور قاعدة البيانات في مكان آمن خارج المستودع.

## 2) تشغيل ملف قاعدة البيانات (`schema.sql`)
1. من القائمة الجانبية افتح **SQL Editor**.
2. انسخ محتوى الملف `supabase/schema.sql` كاملاً والصقه في المحرر ثم اضغط **Run**.
3. يتحقق تلقائياً من إنشاء:
   - الجداول (`profiles`, `governorates`, `districts`, `trade_categories`, `trades`, `settings`, `workers`, `orders`, `notifications`).
   - البيانات الابتدائية (أمانة العاصمة صنعاء + المديريات العشر + المجموعات الأربع للمهن + الإعدادات الافتراضية).
   - سياسات `RLS` الصارمة، ودوال `RPC` الآمنة، وحاويات التخزين الخاصة (`worker-docs`, `order-files`).
   - تفعيل **Realtime** على جدول `notifications`.

## 3) تعطيل تأكيد البريد الإلكتروني (مهم جداً للعمال والمناديب)
لأن التطبيق يحوّل رقم هاتف العامل إلى بريد داخلي مثل `w_967774347612@workers.awn-app.ye` بدون SMS/OTP:
1. افتح **Authentication → Sign In / Providers → Email**.
2. عطّل خيار **Confirm email** ثم اضغط **Save**.

## 4) إنشاء أول حساب مدير (`admin`)
1. افتح **Authentication → Users → Add user → Create new user**.
2. أدخل البريد وكلمة مرور قوية، وفعّل **Auto Confirm User** ثم انسخ `User UID`.
3. نفّذ الاستعلام التالي في **SQL Editor** (استبدل القيم):
```sql
insert into public.profiles (id, full_name, phone, role, is_active)
values (
  'ضع_هنا_USER_UID',
  'مدير منصة عون',
  '967774347612',
  'admin',
  true
);
```

## 5) نسخ المفاتيح العامة إلى `.env.local`
1. افتح **Project Settings → API**.
2. انسخ ملف `.env.example` باسم `.env.local` وضع القيمتين:
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_PUBLIC_KEY
```
> **تحذير أمني:** لا تضع أبداً `service_role` داخل ملفات `.env` الخاصة بالواجهة ولا ترفع `.env.local` إلى GitHub.

## 6) نشر الـ Edge Functions
ثبّت Supabase CLI ثم سجّل دخولك واربط المشروع:
```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy admin-manage-users
supabase functions deploy send-worker-push
```
*(مفاتيح `SUPABASE_URL` و`SUPABASE_ANON_KEY` و`SUPABASE_SERVICE_ROLE_KEY` تُحقن تلقائياً داخل بيئة الدوال في Supabase).*

### ضبط النطاقات المسموح بها (`ALLOWED_ORIGINS`) لدوال الحافة
يُنصح بضبط `ALLOWED_ORIGINS` كسر على الخادم (قائمة مفصولة بفاصلة):
```bash
supabase secrets set ALLOWED_ORIGINS="https://your-domain.pages.dev,https://localhost,capacitor://localhost"
```

## 7) التحقق النهائي
عند إعادة تشغيل `npm run build` بوجود المفاتيح الصحيحة:
- يختفي شريط **وضع المعاينة التجريبي** تلقائياً.
- تتوقف أزرار الدخول السريع التجريبية تماماً ويعمل الدخول الحقيقي عبر Supabase Auth فقط.
