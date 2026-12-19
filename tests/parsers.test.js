// اختبارات محللي النصوص والأسعار: src/prices.js و src/text.js و src/agents/editor-agent.js
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parsePrices, formatPrices } from '../src/prices.js';
import { normalizeAr, detectSignal, isPriceQuestion, isThanksOnly } from '../src/text.js';
import { fixText, guardPrices } from '../src/agents/editor-agent.js';
import { getStr } from '../src/strings.js';

// ===== parsePrices =====
test('parsePrices يقرأ سطر قطعة صحيح', () => {
  const r = parsePrices('قطعة|شاشة|أصلي|1000|2000');
  assert.ok(r);
  assert.equal(r.parts.get('شاشة')[0].min, 1000);
  assert.equal(r.parts.get('شاشة')[0].max, 2000);
  assert.equal(r.parts.get('شاشة')[0].type, 'أصلي');
});

test('parsePrices يرفض مدى أكبر من 4 أضعاف', () => {
  assert.equal(parsePrices('قطعة|شاشة|أصلي|1000|9000'), null);
});

test('parsePrices يفهم غير وذاتي ومصدر', () => {
  assert.deepEqual(parsePrices('غير'), { other: true });
  assert.equal(parsePrices('ذاتي').self, true);
  const r = parsePrices('مصدر|سوق\nقطعة|بطارية|كوبي|200|400');
  assert.equal(r.source, 'سوق');
  assert.equal(r.parts.size, 1);
});

test('parsePrices يشيل الأسطر اللي فيها تسريب من التعليمات', () => {
  assert.equal(parsePrices('قطعة|إجمالي شامل|أصلي|100|200'), null);
});

test('formatPrices يعرض مدى السعر', () => {
  const r = parsePrices('قطعة|شاشة|أصلي|1000|2000');
  const out = formatPrices(r, getStr('ar-eg'));
  assert.ok(out.includes('شاشة'));
  assert.ok(out.includes('1000') && out.includes('2000'));
});

// ===== detectSignal =====
test('detectSignal يكشف الحل والعدم والتصحيح بالعربي والإنجليزي', () => {
  assert.equal(detectSignal('الحمد لله المشكلة اتحلت'), 'solved');
  assert.equal(detectSignal('لسه المشكلة زي ما هي'), 'unsolved');
  assert.equal(detectSignal('ردك غلط'), 'correction');
  assert.equal(detectSignal('it works now'), 'solved');
  assert.equal(detectSignal('did not work'), 'unsolved');
  assert.equal(detectSignal('incorrect'), 'correction'); // ملاحظة: "that is wrong" غير مغطاة في regex الكود
  assert.equal(detectSignal('شكرا'), null); // الشكر بيتحول لـ solved في receptionist مش هنا
  assert.equal(detectSignal('ازاي افتح الواي فاي'), null);
  assert.equal(detectSignal(''), null);
});

// ===== isPriceQuestion / isThanksOnly =====
test('isPriceQuestion يكشف أسئلة السعر', () => {
  assert.equal(isPriceQuestion('بكام الشاشة'), true);
  assert.equal(isPriceQuestion('كام'), true);
  assert.equal(isPriceQuestion('how much is the screen'), true);
  assert.equal(isPriceQuestion('ازاي افتح الواي فاي'), false);
});

test('isThanksOnly: شكر بس يعدي، وشكر مع مشكلة لأ', () => {
  assert.equal(isThanksOnly('شكرا'), true);
  assert.equal(isThanksOnly('شكرا ليك'), true);
  assert.equal(isThanksOnly('شكرا بس لسه المشكلة'), false);
});

// ===== normalizeAr / fixText / guardPrices =====
test('normalizeAr بيطبع التشكيل والهمزات', () => {
  assert.equal(normalizeAr('المشكلة'), 'المشكله');
});

test('fixText يصلح الأخطاء الشائعة', () => {
  assert.equal(fixText('شاشه'), 'شاشة');
  assert.equal(fixText('بطاريه'), 'بطارية');
});

test('guardPrices يشيل أي سعر العميل ما كتبوش', () => {
  assert.ok(guardPrices('سعر الشاشة 500 جنيه', '500').includes('500'));
  const scrubbed = guardPrices('سعر الشاشة 500 جنيه', '');
  assert.ok(!scrubbed.includes('500'));
  assert.ok(scrubbed.includes('سعر حسب السوق'));
});
