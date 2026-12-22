# 🛡️ أمر تسليم كامل — Dooz-Shield (التطبيق ↔ العقل) v2
> **لمن؟** الدردشة المسؤولة عن تطبيق Dooz-Shield على GitHub/الأندرويد.
> **من:** دردشة الموقع (dooz-fix-phone) — بتاريخ 2026-12-21 بعد تحديث v2 (`f9279df`).
> **الهدف:** مطابقة التطبيق بالموقع بالظبط + الزيادات المتاحة بالصلاحيات اللي التطبيق بياخدها.

---

## 1) الحالة الحالية — العقل شغال في الإنتاج
- **العنوان الأساسي:** `https://doozfixphone.fahdooz.workers.dev`
- **صفحة الدرع (ويب):** `/shield` — واجهة AR/EN بتتبع لغة الجهاز.
- **المسارات الجديدة كلها إضافية بالكامل** — المسارات القائمة (`/api/app/*`, `/api/*` القديمة) والحدود الثابتة **ما اتلمستش**.

## 2) عقد الـAPI (المطابق للموقع بالظبط)

### فحص رابط
`POST /api/shield/scan-url`
```json
{ "url": "https://…", "probe": false }
```
- `probe: true` = فحص مباشر للصفحة (محدود 10/h لكل IP — الـApp يبعته بس عند الطلب الصريح).
- الرد: `{ verdict: "clean|suspicious|dangerous", score, attack_types, evidence[{key,weight,detail,ar,en}], recommendations[{ar,en}], meta, agent_text{threat,threat_en,detail,detail_en} }`.

### فحص ملف صغير (≤5MB) — كامل
`POST /api/shield/scan-file`
```json
{ "name": "v7.apk", "content": "<base64>" }
```

### ⭐ فحص APK بأي حجم (جديد v2) — أجزاء مستخرجة محليًا
`POST /api/shield/scan-apk`
```json
{
  "name": "v7.0.0.apk",
  "size": 52428800,
  "sha256": "محسوبة على الجهاز (64 hex) أو null",
  "entries": ["AndroidManifest.xml", "classes.dex", "..."],
  "entryCount": 312,
  "hasLib": true,
  "manifest": "<base64 الـManifest مفكوك ≤2MB>",
  "dex": [ { "name": "classes.dex", "data": "<base64 أول 1.5MB مفكوك>" } ],
  "certs": [ { "name": "META-INF/CERT.RSA", "data": "<base64 ≤128KB>" } ]
}
```
**خوارزمية الاستخراج (على الجهاز — أنت عندك `java.util.zip` أسهل من الويب بكتير):**
1. افتح الـZIP/الـAPK بـ`ZipFile`.
2. اقرا قائمة العناصر كاملة (الأسماء والأحجام) → `entries` + `entryCount` + `hasLib` (أي عنصر تحت `lib/`).
3. `AndroidManifest.xml` → افك ضغطه كامل (مفصول Deflate) → `manifest`.
4. أول ملفين `classes*.dex` → افك ضغط **أول ~2MB بس من المضغوط** (أو الملف كامل لو صغير) واقطع عند **1.5MB مفكوك** → `dex[]`.
5. أول ملفين `META-INF/*.(RSA|DSA|EC)` → كامل (صغير) → `certs[]`.
6. `SHA-256` للملف كامل بـ`MessageDigest` → `sha256`.
7. **الملف نفسه ما بيتبعتش أبدًا** — الأجزاء دي بس (جسم الطلب ≤8MB دائمًا).

**الرد:** نفس شكل scan-file + `meta.sampled: true` + `meta.sha256_source: "client-local" | "unavailable"` + دليل أمين `sampled-scan` بيقول صراحة إن التحليل: الهيكل + الصلاحيات + عيّنات الكود (ما اتقالش «فحص كامل»).

### التهديدات (مترجمة عربي/إنجليزي — جديد v2)
`GET /api/shield/threats` → `{ items: [...] }` — كل عنصر:
```json
{
  "title": "…", "type": "phishing|malware|vulnerability|scam",
  "severity": "low|medium|high|critical",
  "what": "…", "defense": "…",
  "title_ar": "…", "title_en": "…",
  "what_ar": "…", "what_en": "…",
  "defense_ar": "…", "defense_en": "…",
  "source": "CISA KEV | URLhaus | OpenPhish | NVD | AI"
}
```
**القاعدة:** اعرض حسب لغة الجهاز (`*_ar` للعربي، `*_en` للإنجليزي) والحقول الأصلية `title/what/defense` احتياطي. القيم القديمة بتتترجم تدريجيًا (12 عنصر كل دورة).

### الحالة + الباقي
- `GET /api/shield/status` → `{ guardian, lastResearchAt, rulesCount, threatsCount, reportsCount, auditCount }` (أول زيارة بعد 24 ساعة بتشغّل دورة بحث — منتظر ~2-5 ثواني ممكنة).
- `GET /api/shield/rules` → قواعد الكشف المتعلّمة `{items:[{kind:"keyword|tld|host|perm|string", value, note, severity, source}]}` — **استعملها في الفحص المحلي المزدوج** (فلتر أولي على الجهاز + تأكيد من العقل).
- `GET /api/shield/reports` + `GET /api/shield/report?id=` → آخر 50 تقرير (30 يوم).
- `GET /api/shield/audit` + `POST /api/shield/research` = **للمالك فقط** (ترويسة `X-Owner-Key`).

### المصادقة والحدود (ما تتغيرش)
- كل `/api/*` بتقبل `X-App-Key` (نفس مفتاح الأبلكيشن الحالي `VITE_APP_KEY`) — بدونه الشيلد عام زي الصفحة.
- الحدود الثابتة: جسم JSON ≤8MB، الفحص 20/h لكل IP، الـprobe 10/h، والحدود العامة للجلسة/IP ما اتغيرتش.
- **ممنوع** تعديل أي مسار قائم أو حد قائم — كل شي إضافة.

## 3) الزيادات المتاحة للتطبيق بالصلاحيات اللي بياخدها

| # | الزيادة | الإذن المطلوب | ملاحظات |
|---|---------|---------------|---------|
| 1 | **فحص APK قبل التثبيت** (لما المستخدم يفتح ملف APK) | `REQUEST_INSTALL_PACKAGES` / الوصول للـURI | استخرج الأجزاء محليًا (البند 2) وابعتها لـ`scan-apk` — أخف وأسرع من رفع الملف |
| 2 | **فحص كل APK في التخزين** (مسح دوري اختياري) | صلاحية التخزين (SAF يكفي) | طابق SHA-256 بالتهديدات أولًا (أرخص) — بعدين الفحص للجديد بس |
| 3 | **تدقيق التطبيقات المثبتة** | `QUERY_ALL_PACKAGES` | أسماء/حزم + مقارنة بصمات التوقيع بسجل الفحوصات — تقرير «مثبت عندك تطبيق سبق واتصنف خطير» |
| 4 | **زر مشاركة للدرع** (Share Sheet) | بدون إذن | أي لينك/ملف من أي تطبيق → `/shield` |
| 5 | **تحديث قواعد الكشف تلقائيًا** | `INTERNET` | `GET /api/shield/rules` كل 24 ساعة → فلتر محلي |
| 6 | **جدول التهديدات داخل الأبلكيشن** | `INTERNET` | `GET /api/shield/threats` بترجمة لغة الجهاز + إشعار أسبوعي اختياري |
| 7 | **مطابقة بصمة الشهادة** | بدون إذن جديد | بصمة `META-INF/CERT.RSA` (بيعيدها `scan-apk` في evidence) → كشف التطبيقات المقلّدة |
| 8 | **فحص عند نسخ رابط مشبوه** (Clipboard) | بدون إذن (مع تنبيه واضح) | اختياري — يشتغل بس لما المستخدم يفتح الأبلكيشن |
| ⛔ | خدمة إمكانية الوصول / VPN / قراءة الإشعارات | **أذونات حساسة** | **بحاجة موافقة مالك صريحة قبل أي شغل** + وصف أمين للمستخدم |

**قواعد أمانة إجبارية في التطبيق:** الملفات ما بتشتغلش وما بيتخزنش — البصمة والنتائج بس اللي بتتسجل. أي نتيجة فيها جزء غير مفحوص تقول «فحص جزئي» صراحة. مفيش وعود وهمية («حماية 100%» ممنوعة).

## 4) التسليمات
- **باتش العميل (Kotlin + اختبارات JVM):** `dooz-shield-brain-client.patch` في مستودع `dooz-fix-phone` — `git am --3way` على فرع الأبلكيشن.
  - العقد: `ShieldBrainClient.scanLink(url, probe, appKey)` / `scanFile(b64, name)` / `scanApk(parts)` (أضفه بنفس نمط الـdata classes) / `fetchThreats()` / `fetchStatus()`.
  - الـ`X-App-Key` في الذاكرة بس (مش متخزن) + القاعدة `Verdict: SAFE|SUSPICIOUS|MALICIOUS|CLEAN|…`.
- **مصدر الحقيقة للتفاصيل:** `src/shield/*` في `fahdoozsource/dooz-fix-phone` (فرع `arena/95dd1b89-dooz-fix-phone`) — `routes.js` = العقد، `fileScanner.js` = منطق التحليل.

## 5) صلاحية تقنية
- **أي تعارض بين هذا الأمر وكود الأبلكيشن:** الكود الحي على `workers.dev` هو المرجع.
- **الحدود الثابتة للمشروع كله ما تتغيرش** (أمر الشغل) — أي تغيير فيها = اعتراض على المالك أولًا.
- **ممنوع** إدخال أذونات جديدة من غير موافقة المالك المكتوبة.
