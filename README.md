# DOOZ FIX PHONE

موقع تشخيص أعطال الموبايل على Cloudflare Workers.

## الهيكل
- `worker.js`: المنسق والمسارات (`/api/diagnose`, `/api/outcome`, `/api/feedback`, `/api/tts`, `/api/transcribe`, `/api/models`).
- `src/agents/`: الوكلاء، وسجلهم في `registry.js`، والعقد في `src/core/contract.js`.
- `src/data/`: بيانات الموبايلات ومرجع الأعطال.
- `public/`: الواجهة وأدلة الأعطال وصفحة الخصوصية.

## الإعدادات
- Secrets: `GEMINI_API_KEY`، وللإيميل `RESEND_API_KEY` و`OWNER_EMAIL`.
- KV binding: `FEEDBACK`.
- Cron أسبوعي: ملخص الاقتراحات وتحديث الموديلات.

## النشر والتشغيل
أي push على `main` بينشر تلقائيًا من Cloudflare. للتشغيل المحلي: `npx wrangler dev`.

ملف `/googlee174a4bc68f7692d.html` (في `src/seo.js`) لإثبات الملكية في جوجل، ما يتشالش.
