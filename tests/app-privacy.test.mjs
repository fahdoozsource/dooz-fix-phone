// التطبيق في سياسة الخصوصية + كلمات الجذب في الهيرو: كل نص مترجم والأذونات بالظبط زي كود البناء.
// فحص حقايق ثابتة على الملفات (بدون شبكة).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync('public/index.html', 'utf8');
const privacy = readFileSync('public/privacy.html', 'utf8');
const i18n = readFileSync('public/i18n.js', 'utf8');

test('سياسة الخصوصية: قسم التطبيق موجود عربي وإنجليزي', () => {
  assert.ok(privacy.includes('<h2>التطبيق</h2>'), 'AR app section missing');
  assert.ok(privacy.includes('<h2>The app</h2>'), 'EN app section missing');
});

test('التطبيق: بيعمل إيه + الأذونات الحقيقية (كاميرا/ميكروفون وقت الفحص بس)', () => {
  for (const w of ['المايك', 'الكاميرات', 'حساسات الحركة', 'البطارية', 'الكاميرا', 'الميكروفون']) {
    assert.ok(privacy.includes(w), `privacy must cover: ${w}`);
  }
  assert.ok(privacy.includes('وقت الفحص بس'), 'permissions must be check-time only');
  assert.ok(privacy.includes('مبيطلبش أذونات الموقع'), 'must deny location/contacts permissions');
  assert.ok(privacy.includes('never requests location'), 'EN must deny location/contacts permissions');
  assert.ok(privacy.includes('مفيش تسجيل صوت أو فيديو'), 'live-check-only claim missing');
});

test('كلمات الجذب في الهيرو: «تشخيص أدق» + السطر الصغير + مخفيين في الشات', () => {
  assert.ok(html.includes('تشخيص أدق'));
  assert.ok(html.includes('حمّل التطبيق وفحص موبايلك من جوه'));
  assert.ok(html.includes('body.chatting .app-hook'), 'hook must hide when chatting');
  // الزرار واللوجو زي ما هما
  assert.ok(html.includes('⬇ حمّل التطبيق'));
  assert.ok(html.includes('/logo.png'));
});

test('الترجمة: الكلمتين ليهم مقابل إنجليزي في i18n', () => {
  assert.ok(i18n.includes('"تشخيص أدق": "More accurate diagnosis"'));
  assert.ok(i18n.includes('"حمّل التطبيق وفحص موبايلك من جوه": "Get the app and check your phone from the inside"'));
});
