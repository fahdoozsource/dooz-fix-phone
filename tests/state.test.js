// اختبارات حالة التعلم والجلسات: src/kb.js و src/agents/watchdog.js
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { sanitizeLearn, planOutcome, buildKbText, findProven } from '../src/kb.js';
import { signSession, verifySession, safeEqual } from '../src/agents/watchdog.js';

const ENV = { GEMINI_API_KEY: 'test-key' };

// ===== sanitizeLearn =====
test('sanitizeLearn يقبل الشكل السليم ويرفض اللي بره القواعد', () => {
  assert.deepEqual(sanitizeLearn({ fp: 'a1b2', o: 'solved', c: false }), { fp: 'a1b2', o: 'solved', c: false });
  assert.equal(sanitizeLearn({ fp: 'A1', o: null, c: false }), null); // حروف كبيرة مرفوضة
  assert.equal(sanitizeLearn({ fp: 'very-long-id-over-12', o: null, c: false }), null);
  assert.deepEqual(sanitizeLearn({ fp: 'a1', o: 'weird', c: 1 }), { fp: 'a1', o: null, c: true });
  assert.equal(sanitizeLearn(null), null);
});

// ===== planOutcome (كل محادثة تُحسب مرة واحدة في كل اتجاه) =====
test('planOutcome يحسب الحل مرة واحدة بس', () => {
  const first = planOutcome({ fp: 'x', o: null, c: false }, 'solved');
  assert.deepEqual(first.d, { ok: 1, bad: 0, c: 0 });
  const again = planOutcome(first.l, 'solved');
  assert.deepEqual(again.d, { ok: 0, bad: 0, c: 0 }); // ما يتكررش
});

test('planOutcome ينقل العدّاد لو العميل غيّر رأيه', () => {
  const r = planOutcome({ fp: 'x', o: 'solved', c: false }, 'unsolved');
  assert.deepEqual(r.d, { ok: -1, bad: 1, c: 0 });
  assert.equal(r.l.o, 'unsolved');
});

test('planOutcome التصحيح مرة واحدة', () => {
  const first = planOutcome({ fp: 'x', o: null, c: false }, 'correction');
  assert.equal(first.d.c, 1);
  assert.equal(planOutcome(first.l, 'correction').d.c, 0);
});

// ===== buildKbText / findProven =====
test('buildKbText و findProven يتعاملوا مع القايمة الفاضية', () => {
  assert.equal(buildKbText([]), '');
  assert.equal(findProven([]), null);
});

test('findProven يلاقي أفضل حالة ناجحة لنفس الموديل', () => {
  const entries = [
    { id: 'a', s: 'المشكلة: كذا | الحل: كذا', sc: 'm', ok: 3, bad: 0, c: 0 },
    { id: 'b', s: 'المشكلة: كذا | الحل: كذا', sc: 'b', ok: 9, bad: 0, c: 0 } // ماركة بس: ما تدخلش
  ];
  const p = findProven(entries);
  assert.equal(p.n, 3);
});

// ===== الجلسات الموقّعة =====
test('signSession/verifySession: توكن سليم يعدي وIP غلط لأ', async () => {
  const token = await signSession(ENV, '1.2.3.4');
  assert.ok(token);
  assert.equal(await verifySession(ENV, '1.2.3.4', token), true);
  assert.equal(await verifySession(ENV, '5.6.7.8', token), false); // مربوط بالـ IP
});

test('verifySession يرفض التوكن المنتهي والمزوّر', async () => {
  const expired = await signSession(ENV, '1.2.3.4', -1000); // انتهى من زمان
  assert.equal(await verifySession(ENV, '1.2.3.4', expired), false);
  assert.equal(await verifySession(ENV, '1.2.3.4', 'garbage'), false);
  assert.equal(await verifySession(ENV, '1.2.3.4', ''), false);
});

test('من غير مفتاح ما فيش توكن', async () => {
  assert.equal(await signSession({}, '1.2.3.4'), '');
});

// ===== safeEqual =====
test('safeEqual مقارنة صحيحة', async () => {
  assert.equal(await safeEqual('abc', 'abc'), true);
  assert.equal(await safeEqual('abc', 'abd'), false);
  assert.equal(await safeEqual('', ''), true);
});
