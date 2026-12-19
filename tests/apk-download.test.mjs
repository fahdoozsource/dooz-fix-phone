// زرار تحميل التطبيق: الرابط الثابت + تاريخ التحديث + رسائل الأمان والترجمة.
// فحص حقايق ثابتة على الملفات (بدون شبكة) — أي تغيير في الرابط أو غياب الترجمة = فشل.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync('public/index.html', 'utf8');
const i18n = readFileSync('public/i18n.js', 'utf8');

const APK_URL = 'https://github.com/fahdoozsource/app-fix-phone/releases/download/apk-latest/DooZ-FIX-PHONE.apk';

test('رابط التحميل الثابت apk-latest موجود في الصفحة', () => {
  assert.ok(html.includes(APK_URL), 'APK download URL missing from index.html');
});

test('تاريخ آخر تحديث بييجي من GitHub API وبيختفي عند الفشل', () => {
  assert.ok(html.includes('/releases/tags/apk-latest'), 'release API endpoint missing');
  assert.ok(/catch\(function \(\) \{ dateEl\.hidden = true; \}\)/.test(html), 'date must hide on fetch failure');
});

test('رسالة الأمان (تفعيل التثبيت) موجودة في الصفحة', () => {
  assert.ok(html.includes('فعّل التثبيت من المتصفح'), 'safety note missing');
});

test('الزرار لأجهزة أندرويد والباقي بيظهره شرح — والقسم مخفي في وضع المحادثة', () => {
  assert.ok(html.includes('apkAlt') && html.includes('android'), 'non-Android explanation/detection missing');
  assert.ok(html.includes('body.chatting #getApp'), 'getApp must hide while chatting');
});

test('ترجمات القسم موجودة في i18n (عربي/إنجليزي)', () => {
  for (const en of ['Live diagnostics app', 'Download the Android app (APK)', 'App last updated', 'allow installation from the browser', 'Download the app']) {
    assert.ok(i18n.includes(en), `i18n missing: ${en}`);
  }
});
