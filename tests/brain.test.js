// اختبارات ذاكرة الإصلاحات العامة (العقل مصدر البيانات): src/kb.js (toPublicFix / isProvenEntry)
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isProvenEntry, toPublicFix, buildKbText, findProven } from '../src/kb.js';

test('isProvenEntry: المجرّب بس اللي يدخل', () => {
  assert.equal(isProvenEntry({ ok: 1, bad: 0, c: 0 }), true);
  assert.equal(isProvenEntry({ ok: 3, bad: 1, c: 0 }), true);
  assert.equal(isProvenEntry({ ok: 0, bad: 0, c: 0 }), false); // ما اتحلش قبل كده
  assert.equal(isProvenEntry({ ok: 1, bad: 1, c: 0 }), false); // متعادل = مش مثبت
  assert.equal(isProvenEntry(null), false);
});

test('toPublicFix: يفكك النص لمشكلة وحل وسجل عام بلا بيانات شخصية', () => {
  const e = { id: 'abc123', s: 'المشكلة: ضعف كونكتور الشحن | الحل: تنظيف المنفذ\nوإعادة تثبيت الفلاتة', ok: 3, bad: 0, sol: 'غيّر السوكت' };
  const f = toPublicFix(e, 'Samsung', 'Galaxy A54', 'البطارية والشحن');
  assert.equal(f.id, 'abc123');
  assert.equal(f.brand, 'Samsung');
  assert.equal(f.rootCause, 'ضعف كونكتور الشحن');
  assert.deepEqual(f.steps, ['تنظيف المنفذ', 'وإعادة تثبيت الفلاتة']);
  assert.equal(f.resolvedCount, 3);
  assert.equal(f.source, 'dooz-kb');
  assert.ok(f.diagnosticSummary.includes('غيّر السوكت'));
});

test('toPublicFix: نص من غير فاصل يتحط كاملا', () => {
  const f = toPublicFix({ id: 'x', s: 'نص حر', ok: 1 }, '', '', '');
  assert.equal(f.rootCause, 'نص حر');
  assert.deepEqual(f.steps, []);
});

test('المساعدات القديمة (findProven/buildKbText) لسه شغالة', () => {
  const p = findProven([{ id: 'a', s: 'المشكلة: كذا | الحل: كذا', sc: 'm', ok: 2, bad: 0, c: 0 }]);
  assert.equal(p.n, 2);
  assert.equal(buildKbText([]), '');
});
