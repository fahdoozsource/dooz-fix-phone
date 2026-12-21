// اختبارات محرك الحكم (الدرجة + التصنيف + التوصيات بلغتين)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildVerdict, scoreToVerdict, attackLabel, verdictSummary, VERDICT_LABELS, ATTACK_LABELS } from '../src/shield/verdict.js';

test('verdict: score thresholds', () => {
  assert.equal(scoreToVerdict(0), 'clean');
  assert.equal(scoreToVerdict(24), 'clean');
  assert.equal(scoreToVerdict(25), 'suspicious');
  assert.equal(scoreToVerdict(59), 'suspicious');
  assert.equal(scoreToVerdict(60), 'dangerous');
  assert.equal(scoreToVerdict(100), 'dangerous');
});

test('verdict: findings sum to score and cap at 100', () => {
  const v = buildVerdict({ subject: 'x', kind: 'url', findings: [{ key: 'a', weight: 40 }, { key: 'b', weight: 45 }, { key: 'c', weight: 40 }], attackTypes: ['phishing'] });
  assert.equal(v.score, 100);
  assert.equal(v.verdict, 'dangerous');
  assert.equal(v.evidence.length, 3);
});

test('verdict: labels bilingual for every attack type', () => {
  for (const id of Object.keys(ATTACK_LABELS)) {
    assert.ok(attackLabel(id, 'ar').length > 1, id + ' needs AR label');
    assert.ok(attackLabel(id, 'en').length > 1, id + ' needs EN label');
  }
  for (const id of Object.keys(VERDICT_LABELS)) {
    assert.ok(VERDICT_LABELS[id].ar && VERDICT_LABELS[id].en, id + ' needs both languages');
  }
});

test('verdict: recommendations match attack type (phishing advice for phishing)', () => {
  const v = buildVerdict({ subject: 'x', kind: 'url', findings: [{ key: 'a', weight: 50, ar: 'd', en: 'd' }], attackTypes: ['phishing'] });
  assert.ok(v.recommendations.some((r) => r.ar.includes('الباسورد')), 'phishing must include password-change advice');
  assert.ok(v.recommendations.every((r) => r.ar && r.en), 'every recommendation bilingual');
});

test('verdict: summary text both languages', () => {
  const v = buildVerdict({ subject: 'x', kind: 'file', findings: [{ key: 'a', weight: 70, ar: 'd', en: 'd' }], attackTypes: ['trojan'] });
  assert.ok(verdictSummary(v, 'ar').includes('خطير'));
  assert.ok(verdictSummary(v, 'en').includes('Dangerous'));
});

test('verdict: clean result without attack types', () => {
  const v = buildVerdict({ subject: 'x', kind: 'url', findings: [], attackTypes: [] });
  assert.equal(v.verdict, 'clean');
  assert.deepEqual(v.attack_types, []);
  assert.ok(v.recommendations.length >= 1);
});
