# دليل تنصيب تطبيق «ذِكر» — خطوة بخطوة

**شو منستعمل:**
- **Supabase**: الداتابيز، والحسابات، والمنبّه يلّي بيبعت الإشعارات. ببلاش وبلا كرت.
- **GitHub Pages**: مكان التطبيق نفسو (الصفحات). ببلاش وبلا كرت.

**شو بدّك:** كمبيوتر، متصفح **Chrome**، وإيميل.
**الوقت:** شي ٤٥ دقيقة أول مرّة.

> 💡 أسماء الأزرار بمواقع Supabase وGitHub ممكن تختلف شوي عن المكتوب هون، لأنّن بيغيّروا التصميم كل فترة. إذا ما لقيت زر، دوّر على كلمة قريبة منّو.

---

## الخطوة ١: فكّ الملف
فكّ `thikr-supabase.zip` عكمبيوترك. بيطلعلك مجلد `thikr` وجوّاتو:
- `docs/`: التطبيق (الصفحات)
- `supabase/`: الداتابيز والمنبّه
- `SETUP.md`: هالدليل

---

## الخطوة ٢: اعمل المفاتيح 🔑
1. افتح المجلد `thikr/docs/` واعمل **دبل كليك على `keys.html`** (لازم يفتح بـ Chrome).
2. بيطلعلك ٣ مفاتيح: `VAPID_PUBLIC_KEY` و `VAPID_PRIVATE_KEY` و `CRON_SECRET`.
3. **انسخهن كلّن واحفظهن بملف نوتس عندك.** رح تحتاجهن بعدين.

> ⚠️ اعمل هالخطوة **مرّة وحدة بس**. إذا عملت مفاتيح جديدة بعدين، كل الناس لازم يرجعوا يفعّلوا الإشعارات.

---

## الخطوة ٣: افتح حساب Supabase واعمل مشروع
1. روح على **supabase.com** ← **Start your project** ← فوت بحساب GitHub أو بإيميلك.
2. **New project**:
   - **Name**: `thikr`
   - **Database Password**: اكبس **Generate a password** و**احفظها بالنوتس** (بتلزمك للنسخ الاحتياطي).
   - **Region**: اختار **Central EU (Frankfurt)**، الأقرب للبنان.
   - **Create new project**، واستنّى دقيقتين لحتى يجهز.

### ٣.أ: طفّي تأكيد الإيميل
1. من القائمة عالشمال: **Authentication** ← **Sign In / Providers** (أو **Providers**) ← **Email**.
2. **طفّي «Confirm email»** ← **Save**.

> ليش؟ Supabase ببلاش ما بيقدر يبعت إيميلات لكل الناس. فمنخلّي التسجيل يصير فوراً بلا إيميل تأكيد.

---

## الخطوة ٤: اعمل الداتابيز
1. من القائمة: **SQL Editor** ← **New query**.
2. افتح الملف `thikr/supabase/schema.sql` بأي برنامج نصوص (Notepad أو TextEdit)، **انسخ كل يلّي فيه**، والصقو بالـ SQL Editor.
3. اكبس **Run** (أو Ctrl+Enter).
4. لازم يطلع **Success. No rows returned**. ✅

---

## الخطوة ٥: حطّ المنبّه والإشعارات (Edge Functions)

### ٥.أ: الأسرار (Secrets)
1. من القائمة: **Edge Functions** ← **Secrets** (أو **Manage secrets**).
2. ضيف هالأربعة (كل واحد Name و Value):

| Name | Value |
|---|---|
| `VAPID_PUBLIC_KEY` | من الخطوة ٢ |
| `VAPID_PRIVATE_KEY` | من الخطوة ٢ |
| `CRON_SECRET` | من الخطوة ٢ |
| `VAPID_SUBJECT` | `mailto:` وبعدها إيميلك، مثلاً `mailto:ali@gmail.com` |

3. **Save**.

### ٥.ب: function الـ tick (المنبّه)
1. **Edge Functions** ← **Deploy a new function** ← **Via Editor**.
2. غيّر الاسم لـ **`tick`** بالزبط.
3. امحي الكود يلّي موجود، وافتح `thikr/supabase/functions/tick/index.ts`، انسخ كل يلّي فيه والصقو.
4. **Deploy function**.
5. بعد ما ينزل، فوت على الـ function ← **Details** (أو **Settings**) ← **طفّي «Enforce JWT verification»** (أو Verify JWT) ← **Save**.

> ⚠️ هيدي ضرورية. بلاها المنبّه ما بيشتغل. الحماية هون بتصير بالـ `CRON_SECRET`.

### ٥.ج: function الـ nudge (تذكير الأصحاب)
1. **Deploy a new function** ← **Via Editor** ← الاسم: **`nudge`**.
2. الصق الكود من `thikr/supabase/functions/nudge/index.ts` ← **Deploy**.
3. هون **خلّي «Enforce JWT verification» مشغول** متل ما هوّي.

---

## الخطوة ٦: شغّل المنبّه كل دقيقة
1. خود **Project ref** تبعك. هوّي الحروف يلّي بالرابط:
   `https://supabase.com/dashboard/project/`**`abcdxyz123`**
2. افتح `thikr/supabase/cron.sql` بالنوتس وبدّل:
   - `PROJECT_REF` بالـ Project ref تبعك
   - `CRON_SECRET` بالسرّ من الخطوة ٢
3. **SQL Editor** ← **New query** ← الصق ← **Run**.
4. **تأكّد إنو شغّال:** استنّى دقيقتين وروح على **Edge Functions** ← **tick** ← **Logs** (أو Invocations). لازم تشوف طلب كل دقيقة، والـ status **200**. ✅
   - إذا شفت **403**: الـ `CRON_SECRET` بـ cron.sql مش نفسو يلّي بالـ Secrets.
   - إذا شفت **401**: نسيت تطفّي JWT verification (الخطوة ٥.ب رقم ٥).

---

## الخطوة ٧: حطّ التطبيق على GitHub Pages

### ٧.أ: افتح حساب وريبو
1. روح على **github.com** ← **Sign up** (إذا ما عندك حساب). اختار username منيح، لأنّو رح يكون جزء من رابط التطبيق.
2. فوق عاليمين: **+** ← **New repository**.
3. **Repository name**: اكتب بالزبط **`USERNAME.github.io`**، وبدّل USERNAME باسمك على GitHub. مثلاً `alihassan.github.io`.
4. خلّيه **Public** ← **Create repository**.

### ٧.ب: ارفع الملفات
1. بصفحة الريبو، اكبس **uploading an existing file**.
2. **اسحب المجلدين `docs` و `supabase` والملف `SETUP.md`** من جوّا مجلد `thikr` لعند الصفحة.
3. استنّى لحتى يخلص الرفع ← **Commit changes**.

### ٧.ج: عبّي config.js
1. بالريبو: افتح `docs` ← `config.js` ← اكبس عالقلم ✏️ (Edit).
2. بدّل الـ `XXXX`:
   - `SUPABASE_URL`: من Supabase: **Project Settings** ← **Data API**، أو زر **Connect** فوق. بيكون متل `https://abcdxyz123.supabase.co`
   - `SUPABASE_ANON_KEY`: من **Project Settings** ← **API Keys**: انسخ الـ **Publishable key** (بيبلّش بـ `sb_publishable_`)، أو الـ **anon public** إذا موجود.
   - `VAPID_PUBLIC_KEY`: من الخطوة ٢.
3. **Commit changes**.

> ✅ هالمفاتيح الثلاثة **عاديّ يكونوا علنيين**. الحماية بالداتابيز نفسها. بس **أبداً ما تحطّ** `VAPID_PRIVATE_KEY` ولا `CRON_SECRET` ولا الـ secret/service_role key هون.

### ٧.د: شغّل الموقع
1. بالريبو: **Settings** ← **Pages** (عالشمال).
2. **Source**: **Deploy from a branch**.
3. **Branch**: `main`، والمجلد: **`/docs`** ← **Save**.
4. استنّى ١–٣ دقايق. التطبيق صار على: **`https://USERNAME.github.io`** 🎉

### ٧.هـ: قلّ لـ Supabase شو رابطك
**Supabase** ← **Authentication** ← **URL Configuration** ← **Site URL**: حطّ `https://USERNAME.github.io` ← **Save**.

---

## الخطوة ٨: جرّب
1. افتح الرابط عالتلفون.
2. **حساب جديد** ← اسمك، إيميلك، كلمة سر.
3. **حدّد موقعي** ← اسمح بالموقع ← لازم تطلع مواقيت الصلاة.
4. **فعّل الإشعارات** ← اسمح.
5. **الإعدادات** ← حدّ «الإشعارات» اكبس **تجربة** ← لازم يوصلك إشعار ✅

### 📱 عالآيفون
لازم تضيف التطبيق عالشاشة الرئيسية **قبل** ما تفعّل الإشعارات:
Safari ← زر المشاركة ⎋ ← **Add to Home Screen** ← افتحو من الأيقونة ← سجّل ← فعّل الإشعارات.
(بيشتغل من iOS 16.4 وطالع)

### 🤖 عالأندرويد
افتح الرابط بـ Chrome ← بيطلع **Install app** / **تنزيل التطبيق** (أو من ⋮ ← Install app).

---

## الخطوة ٩ (مهمّة): نسخة احتياطية يومية أوتوماتيك
Supabase ببلاش ما بيعمل نسخ احتياطية، فمنخلّي GitHub يعملها كل يوم، مشفّرة وببلاش.

1. **رابط الداتابيز:** Supabase ← زر **Connect** فوق ← **Session pooler** ← انسخ الرابط (بيبلّش `postgresql://postgres.`) وبدّل `[YOUR-PASSWORD]` بكلمة سر الداتابيز من الخطوة ٣.
2. بـ GitHub: الريبو ← **Settings** ← **Secrets and variables** ← **Actions** ← **New repository secret**:
   - `SUPABASE_DB_URL`: الرابط من فوق
   - `BACKUP_PASSPHRASE`: كلمة سر جديدة من عندك، لتشفير النسخ. **احفظها!**
3. ارجع عالريبو ← **Add file** ← **Create new file**.
4. اكتب الاسم بالزبط: **`.github/workflows/backup.yml`**
5. الصق محتوى الملف `thikr/.github/workflows/backup.yml` ← **Commit changes**.
   (إذا ما شفت مجلد `.github`، هوّي مخفي. افتح الملف من Terminal أو فعّل «إظهار الملفات المخفية».)
6. جرّبو: **Actions** ← **backup** ← **Run workflow**. بعد دقيقة لازم يطلع ✅، وتحت بتلاقي **thikr-backup** فيك تنزّلو.

**لترجّع نسخة (وقت الحاجة بس):**
```bash
gpg -d thikr-2026-12-15.sql.gpg > thikr.sql
```
وبعدين بمشروع Supabase جديد: شغّل `schema.sql` (الخطوة ٤)، وبعدها الصق `thikr.sql` بالـ SQL Editor ← Run. بيرجعوا الحسابات (نفس الإيميلات وكلمات السر)، والأصحاب، والإحصائيات. وبعدين كمّل الخطوات ٥–٧ عادي.

---

## إذا بدّك ملف APK للأندرويد
1. روح على **pwabuilder.com** ← حطّ `https://USERNAME.github.io` ← **Start**.
2. **Package for stores** ← **Android** ← **Generate Package** ← نزّل الـ ZIP.
3. جوّاتو: **APK** (للتوزيع عالواتساب)، و**signing key** (احفظو منيح، بيلزمك لكل تحديث)، و**assetlinks.json**.
4. لتشيل شريط العنوان من فوق التطبيق: بالريبو ← **Add file** ← **Create new file**:
   - الاسم: `docs/.well-known/assetlinks.json` ← الصق محتوى assetlinks.json ← Commit.
   - وكمان ملف فاضي اسمو: `docs/.nojekyll` ← Commit.

---

## الحدود المجانية (للعلم)
- الداتابيز ٥٠٠ MB: تطبيقنا بياخد تقريباً ٥٠ MB بالسنة لكل ١٠٠٠ شخص، ومنمحي أوتوماتيك كل شي أقدم من ٤٠٠ يوم.
- المنبّه بياخد ~٤٣ ألف تشغيل بالشهر من أصل ٥٠٠ ألف.
- **إذا ما في أي حركة أسبوع كامل، Supabase بيوقّف المشروع.** المنبّه عم يشتغل كل دقيقة، فهيدا ما لازم يصير. وإذا صار، بيبعتولك إيميل، وبترجّعو بكبسة من الداشبورد.

## تحديث التطبيق بعدين
- **شكل التطبيق / الأذكار:** عدّل الملف بـ GitHub (✏️) ← Commit. بيتحدّث عند الكل خلال دقايق.
- **المنبّه / الجمل التشجيعية:** عدّل `tick` بـ Supabase ← Edge Functions ← tick ← Code ← Deploy.

## إذا ما زبط شي
| المشكلة | الحل |
|---|---|
| الصفحة بتقول «لازم تعبّي config.js» | ما حفظت config.js، أو بعدو فيه XXXX |
| «الحساب انعمل بس لازم تأكيد إيميل» | طفّي Confirm email (الخطوة ٣.أ) |
| المواقيت ما بتطلع | اسمح بالموقع، أو حطّو يدوياً بالإعدادات |
| زر «تجربة» ما بيوصّل إشعار | تأكّد من الـ Secrets (الخطوة ٥.أ)، وإنو `VAPID_PUBLIC_KEY` نفسو بـ config.js وبالـ Secrets |
| tick بيعطي 500 و «Invalid API key» | Supabase ← Project Settings ← API Keys ← انسخ الـ **Secret key** وضيفو كـ Secret اسمو `SERVICE_KEY` |
| tick بيعطي 401 / 403 | شوف الخطوة ٦ رقم ٤ |
| عالآيفون ما في زر إشعارات | لازم تضيفو عالشاشة الرئيسية الأوّل |
