// التطبيق في سياسة الخصوصية + كلمات الجذب في الهيرو: كل نص مترجم والأذونات بالظبط زي كود البناء.
// فحص حقايق ثابتة على الملفات (بدون شبكة).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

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

test('زرار التطبيق فوق في كل الصفحات: الرئيسية + الخصوصية (عربي/إنجليزي) + 20 صفحة أدلة', () => {
  // الرئيسية: في الشريط العلوي وبيفضل ظاهر وقت التشخيص
  assert.ok(html.includes('class="topbar"'), 'index topbar missing');
  assert.ok(!html.includes('body.chatting #getApp'), 'app button must stay visible in the diagnosis view');
  // الخصوصية: الشريط موجود في النسختين (الـ template بيمسح main في وضع EN)
  assert.equal((privacy.match(/apk-latest/g) || []).length, 2, 'privacy needs the app link in AR and EN blocks');
  assert.ok(privacy.includes('class="topbar"'));
  // الأدلة: كل الصفحات (عربي + إنجليزي)
  for (const [dir, label] of [['public/guides/', 'حمّل التطبيق'], ['public/en/guides/', 'Download the app']]) {
    const files = readdirSync(dir).filter((f) => f.endsWith('.html'));
    assert.ok(files.length >= 9, `expected guide pages in ${dir}`);
    for (const f of files) {
      const t = readFileSync(dir + f, 'utf8');
      assert.ok(t.includes('apk-latest'), `guide page missing app button: ${dir}${f}`);
      assert.ok(t.includes(label), `label missing: ${dir}${f}`);
    }
  }
});

test('ريدمي ماركة مستقلة عن شاومي (الموقع + الاكتشاف الأسبوعي)', () => {
  const phones = readFileSync('public/phones.js', 'utf8');
  assert.ok(phones.includes('"Redmi": ['), 'Redmi must be its own brand');
  const xiaomi = phones.match(/"Xiaomi": \[(.*?)\]/)[1];
  assert.ok(!xiaomi.includes('Redmi'), 'no Redmi models inside the Xiaomi list');
  const weekly = readFileSync('src/weekly.js', 'utf8');
  assert.ok(weekly.includes("'Redmi'"), 'weekly discovery must know the Redmi brand');
});
