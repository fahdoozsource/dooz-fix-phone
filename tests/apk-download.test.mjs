// زرار تحميل التطبيق المختصر: كلمتين بس + رابط ثابت، بدون كلام مزدحم.
// فحص حقايق ثابتة على الملفات (بدون شبكة) — أي رجوع للزحامة أو غياب الترجمة = فشل.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync('public/index.html', 'utf8');
const i18n = readFileSync('public/i18n.js', 'utf8');

const APK_URL = 'https://github.com/fahdoozsource/app-fix-phone/releases/download/apk-latest/DooZ-FIX-PHONE.apk';

test('رابط التحميل الثابت apk-latest موجود في الزرار', () => {
  assert.ok(html.includes(APK_URL), 'APK download URL missing from index.html');
});

test('الزرار مختصر: كلمتين بس (حمّل التطبيق) بدون عناوين أو فقرات', () => {
  const m = html.match(/<a id="getApp"[^>]*>([^<]*)<\/a>/);
  assert.ok(m, 'getApp button (<a id="getApp">) missing');
  assert.equal(m[1].trim(), '⬇ حمّل التطبيق', 'button text must be exactly the short label');
  // ممنوع يرجع الكلام القديم المزدحم
  for (const gone of ['تطبيق التشخيص المباشر', 'apk-note', 'apkAlt', 'apkDate', 'فعّل التثبيت من المتصفح']) {
    assert.ok(!html.includes(gone), `clutter must stay removed: ${gone}`);
  }
});

test('مكان الزرار: فوق الصفحة في الشريط العلوي قبل الهيدر (طلب المالك — في كل الصفحات)', () => {
  const heroIdx = html.indexOf('<div class="head">');
  const btnIdx = html.indexOf('id="getApp"');
  const barIdx = html.indexOf('class="topbar"');
  assert.ok(barIdx >= 0 && btnIdx > barIdx, 'button must live in the top bar');
  assert.ok(heroIdx > btnIdx, 'top bar must come above the hero header');
});

test('مفيش سكريبت تاريخ أو كشف أجهزة — الزرار شغال للكل بدون JS', () => {
  assert.ok(!html.includes('/releases/tags/apk-latest'), 'GitHub date-fetch script must stay removed');
  assert.ok(!html.includes('apkBtn'), 'old apkBtn script/element must stay removed');
});

test('الزرار بيفضل ظاهر في وضع التشخيص (طلب المالك)', () => {
  assert.ok(!html.includes('body.chatting #getApp'), 'getApp must stay visible in the diagnosis view');
});

test('ترجمات الزرار موجودة في i18n (عربي/إنجليزي) والقديمة محذوفة', () => {
  assert.ok(i18n.includes('"⬇ حمّل التطبيق": "⬇ Download the app"'), 'button label translation missing');
  assert.ok(i18n.includes('"تحميل التطبيق": "Download the app"'), 'aria-label translation missing');
  for (const gone of ['App last updated', 'Live diagnostics app', 'allow installation from the browser']) {
    assert.ok(!i18n.includes(gone), `old i18n entries must stay removed: ${gone}`);
  }
});
