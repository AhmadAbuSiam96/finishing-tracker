# متتبع تكاليف التشطيب — personal tool على Netlify

تطبيق عربي RTL لإدارة تكاليف التشطيب. البيانات تُحفظ محلياً في المتصفح، وتُنسخ تلقائياً إلى Google Drive، ويُرسل تقرير إلى بريدك **مباشرة من المتصفح عبر Google APIs** — بدون Google Apps Script وبدون Netlify Functions.

## الميزات
- تبويب **الملخص**: رصيد علي = المرسل لعلي − تكاليف التبويبات العادية، وإجماليات كل تبويب، وآخر النشاطات.
- التبويبات الافتراضية: بناء العظم، القصارة، البلاط الداخلي، البلاط الخارجي، التمديدات الصحية، الكهرباء، الدهان، المنيوم الشبابيك، المنيوم المطابخ، الأبواب، أخرى — بالإضافة إلى تبويب «المبلغ المرسل لعلي» الثابت.
- أُزيل تبويب «مدفوعات علي»؛ عناصره القديمة تُنقل إلى «أخرى» تلقائياً.
- تبويبات حرة: تضيف/تسمّي/تلوّن/ترتّب/تحذف. تبويب «المبلغ المرسل لعلي» لا يُحذف.
- كل عنصر: تاريخ + مبلغ + ملاحظة + حقول نصية إضافية اختيارية لكل تبويب، مع أسماء أعمدة قابلة للتعديل.
- رمز PIN محلي لحماية فتح التطبيق.
- نسخة احتياطية JSON جديدة في `Finishing Tracker Backups` على Drive بعد كل تغيير (بعد توقف الإدخال ~١٢ ثانية)، مع زر استعادة.
- إيميل بالملخص وكل الصفوف وآخر تغيير إلى `ahmad.abu.siam.pro@gmail.com`.
- تصدير PDF و Excel و Word، وتصميم متجاوب حتى ٣٢٠px.

## تشغيل محلي
```bash
npm install
npm run dev
```
بدون Google OAuth Client ID يعمل التطبيق في **وضع تجريبي محلي**:
- النسخ تُحفظ في `localStorage`، وزر «استعادة» يعرضها.
- الإيميل يُسجّل في console فقط إلى `ahmad.abu.siam.pro@gmail.com`.
- لا يظهر زر Google في الشريط العلوي.

## إعداد Google (مرة واحدة، بدون Apps Script)
افتح هذه الروابط بالترتيب، وابقَ على نفس المشروع في الشريط العلوي:

1. أنشئ مشروعاً: https://console.cloud.google.com/projectcreate
2. فعّل الواجهتين:
   - Drive: https://console.cloud.google.com/apis/library/drive.googleapis.com
   - Gmail: https://console.cloud.google.com/apis/library/gmail.googleapis.com
3. شاشة الموافقة: https://console.cloud.google.com/apis/credentials/consent
   - User Type: **External**
   - App name: `Finishing Tracker`
   - User support email / Developer email: بريدك
   - **Test users**: أضف الحساب الذي ستسجّل به الدخول في التطبيق
   - في خطوة **Scopes** أضف:
     - `https://www.googleapis.com/auth/drive.file`
     - `https://www.googleapis.com/auth/gmail.send`
4. بيانات الاعتماد: https://console.cloud.google.com/apis/credentials
   - **+ CREATE CREDENTIALS → OAuth client ID**
   - Application type: **Web application** (ليس Desktop)
   - رابط مختصر: https://console.cloud.google.com/apis/credentials/oauthclient
5. تحت **Authorized JavaScript origins** أضف:
   - `http://localhost:5173`
   - `http://localhost:4173`
   - رابط Netlify النهائي مثل `https://YOUR-SITE.netlify.app`
6. انسخ **Client ID** (عام، ليس سراً؛ لا تستخدم Client secret) وضعه في أحد مكانين:
   - الأسهل: الصقه في `HARDCODED_CLIENT_ID` داخل `src/google.ts`، أو
   - انسخ `.env.example` إلى `.env.local` واكتب `VITE_GOOGLE_CLIENT_ID=...`.

بعدها يظهر زر **☁️ Google** أعلى التطبيق. اضغطه مرة واحدة ومنح الصلاحية؛ بعدها تعمل النسخ والإيميل تلقائياً. إذا انتهت صلاحية الجلسة، اضغط الزر مرة أخرى. زر الخروج يمسح الرمز المحلي ويلغي الصلاحية.

إذا ظهر **Access blocked / 403 access_denied**، فالسبب غالباً أن حسابك ليس في **Test users** في شاشة الموافقة، أو أنك اخترت نوع Client غير **Web application**.

> ملاحظة: `VITE_GOOGLE_CLIENT_ID` يُدمج في الملفات أثناء البناء، لذا على Netlify أضفه كـ **Build environment variable** أو استخدم التثبيت المباشر في `src/google.ts`. لا يوجد client secret في المتصفح.

## اختبارات
```bash
npm test          # اختبارات الحسابات والترحية وتقرير الإيميل (Vitest)
npm run test:e2e  # متصفح Chromium (قد يحتاج: npx playwright install chromium)
npm run build     # يجب أن ينجح قبل النشر
```

## النشر
- التطبيق الآن **ثابت بالكامل**: انسخ المجلد إلى GitHub واربطه في Netlify، أو نفّذ `npm run build` واسحب `dist/` إلى Netlify.
- لا حاجة إلى Netlify Functions أو متغيرات `APPS_SCRIPT_URL` / `APPS_SCRIPT_SECRET`.
- بعد الفتح أول مرة: أنشئ PIN، اضغط زر Google، ثم ابدأ بإضافة المصروفات.

## ملاحظات مهمة
- البيانات الأساسية في IndexedDB على جهازك/متصفحك. إذا مسحت بيانات المتصفح، استعد آخر نسخة من زر «استعادة».
- النسخ في Drive خاصة بحساب Google الذي تسجّل الدخول به، والإيميلات تُرسل من نفس الحساب عبر Gmail API.
- Gmail الشخصي له حد يومي؛ التطبيق يوقف الإيميلات بعد ٢٠ رسالة في اليوم ويبقى الحفظ في Drive يعمل (يمكن تعطيل السقف من الإعدادات على مسؤوليتك).
- رمز الوصول يُحفظ في `localStorage` على هذا الجهاز فقط؛ زر تسجيل الخروج يمسحه.

## هيكل الملفات
```
src/google.ts         Drive + Gmail مباشرة + الوضع التجريبي المحلي
src/sync.ts           جدولة الحفظ وإعادة المحاولة وحالة الشريط
src/components/       واجهة React (منها GoogleAuthButton)
tests/                اختبارات Playwright
netlify.toml          إعدادات بناء ثابتة (بدون functions)
.env.example         مكان Client ID الاختياري
```
