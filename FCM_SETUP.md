# دليل ربط إشعارات Firebase (FCM) لتطبيق الأندرويد

هذا الدليل مخصص لتفعيل إشعارات الدفع (Push Notifications) للعمال عند إسناد طلب جديد أو تحديث حالته عبر دالة `send-worker-push`.

## 1) إنشاء مشروع Firebase
1. ادخل إلى [console.firebase.google.com](https://console.firebase.google.com).
2. أنشئ مشروعاً جديداً باسم مثل `Awn Yemen` (يمكن تعطيل Google Analytics لتبسيط الإعداد).

## 2) إضافة تطبيق Android والحصول على `google-services.json`
1. من صفحة المشروع اضغط على أيقونة **Android**.
2. أدخل `package name` مطابقاً لقيمة `appId` في `capacitor.config.ts`.
3. حمّل ملف `google-services.json` وضعه محلياً في المسار:
   ```text
   android/app/google-services.json
   ```
   > **ملاحظة:** هذا الملف مضاف بالفعل إلى `.gitignore` حتى لا يُرفع بالخطأ إلى المستودع العام على GitHub.

## 3) استخراج مفتاح حساب الخدمة (Service Account)
1. من **Project settings → Service accounts**.
2. اضغط **Generate new private key** لتحميل ملف JSON يحتوي على:
   - `project_id`
   - `client_email`
   - `private_key`

## 4) ربط الأسرار بدالة `send-worker-push`
أضف القيم كأسرار خادم في Supabase (دون وضعها أبداً في الكود أو الواجهة):
```bash
supabase secrets set \
  FIREBASE_PROJECT_ID="your-firebase-project-id" \
  FIREBASE_CLIENT_EMAIL="firebase-adminsdk-...@your-project.iam.gserviceaccount.com" \
  FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```
ثم أعد نشر الدالة عند الحاجة:
```bash
supabase functions deploy send-worker-push
```

## 5) ملاحظة أمان لمستودع GitHub العام
- لا ترفع أبداً الملفات التالية إلى GitHub:
  - `.env`, `.env.*` (باستثناء `.env.example` الفارغ)
  - `*.jks`, `*.keystore` (مفاتيح توقيع APK)
  - `android/app/google-services.json`
  - ملف JSON الخاص بحساب الخدمة (`service-account.json`)
- عند بناء APK تلقائياً عبر GitHub Actions، احفظ هذه الملفات داخل **GitHub Repository Secrets** فقط.
