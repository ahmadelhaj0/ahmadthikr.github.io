# تطبيق الأندرويد «ذِكر» — دليل خطوة بخطوة

هالتطبيق **تطبيق أندرويد حقيقي** (مش موقع ملفوف). فيه:
- ⏰ **منبّه الصلاة**: بيضل يرنّ لحتى تكبس «غفوة ٥ دقايق» أو «إيقاف».
- 🔔 إشعارات الصلاة والأذكار **بتنعمل عالتلفون نفسو**: أدقّ، وبتشتغل بلا نت.
- 💌 تذكير الأصحاب بيوصل عن طريق **Firebase**.
- 🧩 **ودجت عالشاشة الرئيسية**: مواقيت الصلاة، والأذكار مع زر «قرأت ✓».
- كل شي تاني متل الموقع: الأذكار، المواقيت، الأصحاب، «مين ملتزم؟».

**GitHub هوّي يلّي بيبني الـ APK** (ببلاش). إنت بتكبس زر، وبعد ٥–١٠ دقايق بيطلعلك الملف.

**الوقت:** شي ٣٠–٤٠ دقيقة أول مرّة.

> 📁 **الملفات يلّي بعتلك ياهن:**
> - `thikr-android.zip`: كل ملفات المشروع (محدّثة)
> - `thikr-release.keystore`: **مفتاح توقيع التطبيق** ⚠️
> - `ANDROID_KEYSTORE_BASE64.txt` و `ANDROID_KEYSTORE_PASSWORD.txt`: نفس المفتاح بصيغة نصّ لـ GitHub
>
> ⚠️ **احفظ الملفات التلاتة الأخيرة بمكان آمن (Google Drive مثلاً).** بلاهن ما فيك تحدّث التطبيق عند الناس أبداً.

---

## الخطوة ١: Supabase: جدول جديد
1. Supabase ← **SQL Editor** ← **New query**.
2. افتح `thikr/supabase/update-android.sql` بالنوتس ← انسخ ← الصق ← **Run**.
3. لازم يطلع **Success** ✅

---

## الخطوة ٢: Firebase (لتذكير الأصحاب)

### ٢.أ: اعمل مشروع
1. روح على **console.firebase.google.com** ← فوت بحساب Google.
2. **Create a project** (أو Add project) ← الاسم: `thikr` ← Continue.
3. **Google Analytics**: طفّيه ← **Create project** ← استنّى ← **Continue**.

### ٢.ب: ضيف تطبيق الأندرويد
1. بالصفحة الرئيسية للمشروع، اكبس على أيقونة **Android** 🤖 (أو **+ Add app** ← Android).
2. **Android package name**، اكتب بالزبط:
   ```
   io.github.ahmadelhaj0.thikr
   ```
3. **App nickname**: `ذكر` ← **Register app**.
4. **Download google-services.json** ← احفظو ⭐
5. الخطوات الباقية: **Next** ← **Next** ← **Continue to console**. ما بدّك تعمل شي فيها.

### ٢.ج: مفتاح السيرفر (Service account)
1. فوق عالشمال: ⚙️ ← **Project settings**.
2. تبويب **Service accounts** ← **Generate new private key** ← **Generate key**.
3. بينزل ملف JSON (اسمو متل `thikr-firebase-adminsdk-xxxx.json`) ⭐ **سرّي**، احفظو.
4. بنفس الصفحة، تبويب **Cloud Messaging**: تأكّد إنو **Firebase Cloud Messaging API (V1)** مكتوب حدّو **Enabled** ✅

---

## الخطوة ٣: Supabase: حطّ مفتاح Firebase وحدّث `nudge`
1. **Edge Functions** ← **Secrets** ← ضيف:

| Name | Value |
|---|---|
| `FCM_SERVICE_ACCOUNT` | **كل محتوى** ملف الـ JSON من ٢.ج (افتحو بالنوتس، Ctrl+A، Ctrl+C) |

2. **Edge Functions** ← **nudge** ← **Code** ← امحي كل شي ← الصق محتوى `thikr/supabase/functions/nudge/index.ts` الجديد ← **Deploy**.

---

## الخطوة ٤: GitHub: ارفع الملفات

### ٤.أ: ملفات المشروع
1. الريبو ← الصفحة الرئيسية (Code) ← **Add file** ← **Upload files**.
2. من مجلد `thikr` اسحب **سوا بمرّة وحدة**:
   - مجلد **`android`** كلّو
   - **`package.json`**
   - **`package-lock.json`**
   - **`capacitor.config.json`**
   - **`ANDROID.md`**
3. **Commit changes**.

### ٤.ب: ملفات الموقع المعدّلة
1. افتح مجلد **`docs`** ← **Add file** ← **Upload files**.
2. اسحب **`app.js`** و**`style.css`** (من `thikr/docs`) ← **Commit changes**.

⚠️ **ما ترفع `config.js`**، خلّي يلّي عندك متل ما هوّي.

### ٤.ج: ملف البناء
1. الريبو ← **Add file** ← **Create new file**.
2. الاسم: **`.github/workflows/android.yml`**
3. افتح `thikr/.github/workflows/android.yml` بالنوتس (مجلد `.github` مخفي: ويندوز ← View ← Hidden items، ماك ← Cmd+Shift+.) ← انسخ ← الصق ← **Commit changes**.

---

## الخطوة ٥: GitHub: الأسرار
الريبو ← **Settings** ← **Secrets and variables** ← **Actions** ← **New repository secret**. ضيف التلاتة:

| Name | Secret |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | محتوى `ANDROID_KEYSTORE_BASE64.txt` (نصّ طويل، انسخو كلّو) |
| `ANDROID_KEYSTORE_PASSWORD` | محتوى `ANDROID_KEYSTORE_PASSWORD.txt` |
| `GOOGLE_SERVICES_JSON` | محتوى `google-services.json` من Firebase (٢.ب) |

---

## الخطوة ٦: ابني الـ APK 🎉
1. الريبو ← تبويب **Actions**.
2. عالشمال: **android-apk** ← عاليمين **Run workflow** ← **Run workflow**.
3. استنّى **٥–١٠ دقايق** (أوّل مرّة أطول). Refresh.
4. ✅ **صح أخضر**: روح عالصفحة الرئيسية للريبو ← عاليمين **Releases** ← **ذِكر 1.x** ← **thikr.apk** 📦

**رابط التنزيل الثابت** (دايماً بيجيب آخر نسخة)، فيك تبعتو للناس:
```
https://github.com/ahmadelhaj0/ahmadelhaj0.github.io/releases/latest/download/thikr.apk
```

❌ **إذا طلع X أحمر:** اكبس عليه ← اكبس عالخطوة الحمرا ← **ابعتلي صورة**، ومنصلّحها.

---

## الخطوة ٧: نزّلو عالتلفون وجرّب
1. **إذا عندك التطبيق القديم** (يلّي عملناه بـ PWABuilder): **امحيه الأوّل**. هيدا تطبيق تاني.
2. نزّل `thikr.apk` من الرابط ← **Install** (اسمح «مصادر غير معروفة» إذا سأل، وإذا طلع Play Protect: **Install anyway**).
3. افتح التطبيق ← **سجّل دخول** بنفس حسابك.
4. **حدّد موقعي** ← اسمح.
5. **فعّل الإشعارات** ← اسمح.
6. **⚙️ الإعدادات** ← **⏰ منبّه الصلاة**:
   - شغّل الصلوات يلّي بدّك منبّه إلها (مثلاً الفجر).
   - إذا طلعلك **«المنبّه ممكن يتأخّر»** ← **فتح الإعدادات** ← فعّل **Allow setting alarms and reminders**.
   - إذا طلعلك **«شاشة المنبّه»** ← **فتح الإعدادات** ← فعّل **Allow full screen notifications**.
   - اكبس **جرّب المنبّه** ← سكّر الشاشة ← بعد ١٠ ثواني لازم يرنّ ويضل يرنّ، مع **غفوة ٥ دقايق** و**إيقاف** ✅
7. تحت بـ **📅 الإشعارات الجاية** بتشوف كل الإشعارات والمنبّهات المبرمجة.

### 🧩 حطّ الودجت عالشاشة الرئيسية
1. **افتح التطبيق مرّة** (لينزل المواقيت والأذكار عالودجت).
2. اكبس مطوّل على مكان فاضي بالشاشة الرئيسية ← **Widgets** (أدوات).
3. دوّر على **ذِكر** ← بتلاقي **مواقيت الصلاة** و**الأذكار** ← اسحب يلّي بدّك ياه عالشاشة.
4. فيك تكبّرو أو تزغّرو: اكبس عليه مطوّل واسحب الأطراف.

**ودجت الأذكار:**
- من الفجر للعصر بيورجيك **أذكار الصباح**، وبعدها **أذكار المساء**.
- **«قرأت ✓»** بينقّص العدد، ولما يخلص الذكر بيطلع يلّي بعدو. **«تخطّي»** بينقلك للي بعدو.
- لما تخلّص كلّن، بتنحسب إنك قريتها، وبتوصل للسيرفر أوّل ما تفتح التطبيق (والسلسلة 🔥 بتكمّل).
- إذا الذكر طويل (متل آية الكرسي)، كبّر الودجت ليبيّن كلّو، أو اكبس عالنص ليفتح التطبيق.

### 💡 نصيحة للتلفونات يلّي بتسكّر التطبيقات (Xiaomi، Samsung، Huawei، Oppo)
**Settings ← Apps ← ذِكر ← Battery ← Unrestricted / No restrictions**، لحتى المنبّه ما يتأخّر.

---

## التحديثات بعدين
- **أي تعديل** (أذكار، شكل، ميزة): بعد ما ترفعو على GitHub ← **Actions ← android-apk ← Run workflow** ← بيطلع APK جديد.
- الناس بينزّلوه **من نفس الرابط** وبيركب **فوق القديم** بلا ما ينمحى شي.
- ⚠️ هيدا بيزبط بس لأنّو كل النسخ موقّعة **بنفس المفتاح**. **ما تغيّر الأسرار** `ANDROID_KEYSTORE_*` أبداً.
- **الموقع (للآيفون)** بيضل شغّال متل ما هوّي، وبيتحدّث لحالو.
