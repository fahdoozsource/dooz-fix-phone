// اختبارات محرك التحليل وسلّم الدليل: src/analysis.js — حتمي بالكامل (من غير نموذج).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { analyzeCharging, validateAnalysis, validateCustomerMessage, checkConsistency, fallbackMessages, SCHEMA_VERSION } from '../src/analysis.js';
import { charging } from '../src/knowledge/charging.js';

test('حالات التقييم الخمسة بتطابق النتائج المتوقعة (المستوى/المنطقة/القياس الجاي)', () => {
  for (const c of charging.cases) {
    const a = analyzeCharging({ symptom: c.symptom, measurements: c.measurements });
    assert.equal(a.level, c.expected.level, c.id + ' level: ' + a.level);
    assert.equal(a.zone_id, c.expected.zone, c.id + ' zone');
    assert.equal(a.next_measurement, c.expected.next, c.id + ' next: ' + a.next_measurement);
    if (c.expected.part) assert.equal(a.part_if_any, c.expected.part, c.id + ' part');
    if (!c.expected.part) assert.equal(a.part_if_any, null, c.id + ' part must be null');
  }
});

test('سلّم الدليل: من غير قياس يفضل مستوى zone ومن غير تسمية قطعة', () => {
  const a = analyzeCharging({ symptom: 'no-charge', measurements: [] });
  assert.equal(a.level, 'zone');
  assert.equal(a.part_if_any, null);
  const v = validateAnalysis(a, []);
  assert.equal(v.ok, true);
});

test('سلّم الدليل: مستوى أعلى من غير قياس = رفض (حتى لو النموذج حاول)', () => {
  const fake = {
    schema_version: SCHEMA_VERSION, family: 'charging', level: 'suspected_part', zone: 'البطارية', part_if_any: 'البطارية',
    confidence: 'عالي', evidence: [], ruled_out: [], next_measurement: null,
    customer_message_ar: 'البطارية تالفة لازم تتغير.', customer_message_en: 'battery dead', technician_note: 'x'
  };
  const v = validateAnalysis(fake, []);
  assert.equal(v.ok, false);
  assert.ok(v.errors.includes('ladder:level_requires_measurement'));
});

test('سلّم الدليل: تسمية قطعة في مستوى zone = رفض — وباستمرارية مؤكدة تبقى confirmed', () => {
  const zoneFake = analyzeCharging({ symptom: 'no-charge', measurements: [{ id: 'vbus', value: '0' }] });
  assert.equal(zoneFake.level, 'zone');
  const bad = { ...zoneFake, part_if_any: 'فلاتة الشحن', customer_message_ar: 'الفلاتة تالفة.' };
  const v = validateAnalysis(bad, [{ id: 'vbus', value: '0' }]);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some((e) => e.startsWith('ladder:') || e.startsWith('message:')));
  // رسائل مستوى zone نفسها ممنوع فيها أسماء قطع
  assert.equal(validateCustomerMessage('الفلاتة تالفة لازم تتغير.', 'zone').ok, false);
  assert.equal(validateCustomerMessage('المشكلة على الأرجح في مسار الطاقة قبل دائرة الشحن.', 'zone').ok, true);
  // المستوى الأعلى يسمح بالتسمية
  assert.equal(validateCustomerMessage('القياسات أكّدت إن الفلاتة الشحن هي سبب العطل.', 'confirmed').ok, true);
});

test('«غير متاح» = غياب دليل مش قيمة — مش بتدخل في evidence كمطابقة', () => {
  const a = analyzeCharging({ symptom: 'no-charge', readings: { batteryTemp: 'غير متاح' }, measurements: [{ id: 'vbus', value: 'غير متاح' }] });
  assert.equal(a.level, 'zone');
  const m = a.evidence.find((e) => e.id === 'vbus');
  assert.equal(m.matched, false);
  assert.ok(a.consistency.some((c) => c.code === 'missing_reading'));
  assert.equal(validateAnalysis(a, [{ id: 'vbus', value: 'غير متاح' }]).ok, true);
});

test('قياس مش معروف في القاعدة مالوش أي تأثير', () => {
  const a = analyzeCharging({ symptom: 'no-charge', measurements: [{ id: 'made-up-ic', value: '123' }] });
  assert.equal(a.level, 'zone');
  assert.equal(a.evidence.filter((e) => e.matched).length, 0);
});

test('كشف التناقض: جهد واصل + تيار صفر = ملاحظة تفسيرية', () => {
  const notes = checkConsistency({ measurements: [{ id: 'vbus', value: '5' }, { id: 'ibus', value: '0' }] });
  assert.ok(notes.some((n) => n.code === 'vbat_blocks_or_ic'));
});

test('الرسائل الافتراضية بتعدي على المدقق في كل المستويات', () => {
  for (const c of charging.cases) {
    const a = analyzeCharging({ symptom: c.symptom, measurements: c.measurements });
    const v = validateAnalysis(a, c.measurements);
    assert.equal(v.ok, true, c.id + ': ' + v.errors.join(','));
    const f = fallbackMessages(a);
    assert.ok(f.ar && f.en);
    assert.equal(validateCustomerMessage(f.ar, a.level, 'ar').ok, true, c.id + ' message');
  }
});

test('الشكل الخارجي (schema) مطابق لخطة سلّم الدليل', () => {
  const a = analyzeCharging({ symptom: 'intermittent-charge', measurements: [{ id: 'flex-continuity', value: 'open' }] });
  for (const k of ['level', 'zone', 'part_if_any', 'confidence', 'evidence', 'ruled_out', 'next_measurement', 'customer_message_ar', 'customer_message_en', 'technician_note']) {
    assert.ok(k in a, 'missing ' + k);
  }
  assert.equal(a.schema_version, SCHEMA_VERSION);
  assert.equal(a.level, 'confirmed');
  assert.ok(a.evidence.some((e) => e.expected && e.expected.includes('تقريبي')));
});
