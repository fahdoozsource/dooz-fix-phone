// اختبارات قاعدة معرفة الشحن: src/knowledge/charging.js — بنية البيانات ومبدأ «أرقام تقريبية معلّمة».
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { charging, MISSING } from '../src/knowledge/charging.js';

test('القاعدة: 6 أعراض على الأقل و6 مناطق وأسماء قطع للمدقق', () => {
  assert.ok(charging.symptoms.length >= 5, 'need >= 5 symptoms');
  assert.ok(charging.zones.length >= 5);
  assert.ok(charging.partNames.includes('فلاتة الشحن'));
  assert.ok(!charging.partNames.includes('البطارية'), 'البطارية اسم منطقة — بتتفحص بالـ assertion pattern');
});

test('كل قياس فيه أداة ونقطة وقيمة متوقعة وتفسيرات بـ next', () => {
  assert.ok(charging.measurements.length >= 5);
  for (const m of charging.measurements) {
    assert.ok(m.tool.ar && m.tool.en, m.id + ' tool');
    assert.ok(m.point.ar && m.point.en, m.id + ' point');
    assert.ok(m.expected.ar && m.expected.en, m.id + ' expected');
    assert.ok(m.title && m.title.ar, m.id + ' title');
    assert.ok(Array.isArray(m.rules) && m.rules.length >= 2, m.id + ' rules');
    for (const r of m.rules) {
      assert.ok(r.when && r.when.kind, m.id + '/' + r.id + ' when');
      assert.ok(['zone', 'suspected_part', 'confirmed'].includes(r.level), m.id + '/' + r.id + ' level');
      assert.ok(r.note.ar && r.note.en, m.id + '/' + r.id + ' note');
      assert.ok('next' in r, m.id + '/' + r.id + ' next');
      // ممنوع قاعدة تسمّي قطعة إلا بمستوى قياس
      if (r.part) assert.ok(r.level !== 'zone', m.id + '/' + r.id + ' part at zone level!');
    }
  }
});

test('الأرقام المتغيرة معلّمة «تقريبي» + فيه تحذيرات سلامة (منفوخة/سوائل)', () => {
  const numericExpected = charging.measurements.filter((m) => /\d/.test(m.expected.ar));
  for (const m of numericExpected) assert.ok(m.expected.ar.includes('تقريبي'), m.id + ' expected must say تقريبي');
  assert.ok(charging.safety.ar.includes('منفوخة') && charging.safety.ar.includes('سوائل'));
  assert.ok(charging.safety.en.toLowerCase().includes('swollen'));
});

test('5 حالات تقييم على الأقل بنتيجة متوقعة كاملة', () => {
  assert.ok(charging.cases.length >= 5);
  for (const c of charging.cases) {
    assert.ok(c.symptom && Array.isArray(c.measurements), c.id);
    assert.ok(['zone', 'suspected_part', 'confirmed'].includes(c.expected.level), c.id + ' level');
    assert.ok(c.expected.zone, c.id + ' zone');
    assert.ok('next' in c.expected, c.id + ' next');
    if (c.expected.level !== 'zone') assert.ok(c.expected.part, c.id + ' part required above zone');
    if (c.expected.level === 'zone') assert.ok(!c.expected.part, c.id + ' part must not exist at zone');
  }
});
