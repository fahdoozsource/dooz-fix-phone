# DOOZ FIX PHONE

موقع تشخيص أعطال الموبايل على Cloudflare Workers.

## الهيكل
- `worker.js`: المنسق والمسارات (`/api/diagnose`, `/api/outcome`, `/api/feedback`, `/api/tts`, `/api/transcribe`, `/api/models`).
- `src/agents/`: الوكلاء، وسجلهم في `registry.js`، والعقد في `src/core/contract.js`.
- `src/data/`: بيانات الموبايلات ومرجع الأعطال.
- `public/`: الواجهة وأدلة الأعطال وصفحة الخصوصية.

## الإعدادات
- Secrets: `GEMINI_API_KEY` (أساسي)، `SESSION_SECRET` (سر مخصص لتوكن الجلسة — مُوصى به)، وللإيميل `RESEND_API_KEY` و`OWNER_EMAIL`.
- Secrets اختيارية: `OWNERCUSTOM_KEY` (مفتاح وضع صاحب الموقع)، `APP_API_KEY` + `APP_SERVER_KEY` (بوابة الأبليكيشن)، `FIRECRAWL_API_KEY` + `FIRECRAWL_DAILY_CAP` (بحث الويب)، `AUTO_ADD_MODELS=off` (لطلب موافقة قبل إضافة الموديلات الجديدة).
- Bindings: KV باسم `FEEDBACK`، وDurable Object باسم `QUOTA` (class `QuotaDO`) للعدّاد اليومي الذري.
- Cron أسبوعي: ملخص الاقتراحات وتحديث الموديلات.

## الاختبارات
`npm test` — اختبارات `node:test` بدون مكتبات خارجية (على parsers وkb والجلسات والعدّاد).

## النشر والتشغيل
أي push على `main` بينشر تلقائيًا من Cloudflare. للتشغيل المحلي: `npx wrangler dev`.

ملف `/googlee174a4bc68f7692d.html` (في `src/seo.js`) لإثبات الملكية في جوجل، ما يتشالش.
