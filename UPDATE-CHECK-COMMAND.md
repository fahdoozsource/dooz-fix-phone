# 🔄 أمر نظام التحديثات الذاتي — لكل منتجات DOOZ (لكل دردشة ماسكة تطبيق/وكيل)
> **من:** دردشة الموقع — 2026-12-21. **الهدف:** أي منتج عند المستخدم يكتشف تحديث الموقع/العقل فورًا ويبعتله رابط التحميل المباشر.

## 1) نقطة التحديثات (جاهزة على العقل — مفيش شغل سيرفر تاني)
`GET https://doozfixphone.fahdooz.workers.dev/api/version`
(عام، خفيف، الكاش عندنا 30 دقيقة — يعني مفيش مشكلة من الفحص اليومي)

الرد:
```json
{
  "brain": { "version": "2.1.0", "updated_at": "2026-12-21", "notes_ar": ["…"], "notes_en": ["…"] },
  "app": { "version": "v7.1.0", "publishedAt": "2026-12-20T10:00:00Z", "notes": "…", "apkUrl": "https://github.com/…/DooZ-FIX-PHONE.apk" },
  "checkedAt": 1766310000000
}
```
- `app.version` + `app.publishedAt` = **أحدث إصدار APK** (من GitHub releases تلقائيًا — دايمًا محدث).
- `app.apkUrl` = **رابط التحميل المباشر** لأحدث نسخة (دايمًا صحيح).
- `brain.*` = إصدار العقل + أهم التحديثات (عربي/إنجليزي) — للعرض في التطبيق.

## 2) الخوارزمية المطلوبة في كل عميل (تطبيق/وكيل)
1. **متى يفحص؟** عند فتح المنتج + مرة كل **24 ساعة** (احفظ آخر وقت فحص في الإعدادات المحلية).
2. **يفحص إزاي؟** `GET /api/version` بمهلة 6 ثواني.
3. **المقارنة:** لو `app.publishedAt` (أو `app.version`) أحدث من اللي معاك محفوظ → **فيه تحديث**.
4. **التنبيه:** بانر/إشعار واضح: **«فيه تحديث جديد — اضغط للتحميل»** + زرار بيفتح `app.apkUrl` على طول (بدون خطوات).
5. **اعرض تغييرات العقل** (`brain.notes_ar` أو `notes_en` حسب لغة الجهاز) في صفحة «حول/التحديثات».
6. **من غير إنترنت أو فشل:** اسكت من غير مضايقة (الخطوة دي اختيارية تمامًا).
7. **ممنوع** الفحص أكتر من مرة كل ساعة، والتخزين = إعدادات محلية بس (مفيش حسابات ولا تسجيل).

## 3) تنفيذ مقترح سريع
### أندرويد (Kotlin) — نفس نمط ShieldBrainClient:
```kotlin
// في onStart (أو Thread خلفية): كل 24 ساعة
val v = JSONObject(fetchString("https://doozfixphone.fahdooz.workers.dev/api/version"))
val latest = v.getJSONObject("app").getString("publishedAt")
if (latest > prefs.getString("lastKnownApk", "")) {
    showUpdateBanner(v.getJSONObject("app").getString("apkUrl")) // زرار بيفتح الرابط مباشرة
    prefs.edit().putString("lastKnownApk", latest).apply()
}
```
### مايند سمارت (Python) — عند الإقلاع:
```python
import json, urllib.request
v = json.load(urllib.request.urlopen("https://doozfixphone.fahdooz.workers.dev/api/version", timeout=6))
print("أحدث إصدار:", v["app"]["version"], "— التحميل:", v["app"]["apkUrl"])
```
(وعندك كاش/TTL في router_memory ينفع تخزن فيه آخر فحص.)

## 4) ملاحظات صلاحية
- النظام ده **إضافة** — مبيغيرش أي عقد قائم ولا حدود.
- رابط `apkUrl` دايمًا أحدث نسخة (tag متحرك `apk-latest`) — مفيش روابط تتقديم أبدًا.
- لو عاوز التطبيق يفحص تحديثات **نفسه** (نسخة الأبلكيشن) يقارن `BuildConfig.VERSION_NAME` بـ`app.version` — وأي اختلاف في التصميم قرار فني حر.
