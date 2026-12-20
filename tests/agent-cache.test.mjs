// الكاش المشترك لكل العملاء: أسعار القطعة+الموديل 12 ساعة + تشخيص الجهاز+الموديل+العطل 12 ساعة.
// توفير توكنز والاستضافة المجانية — بدون أي بيانات شخصية، وبدون صور في كاش التشخيص.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { diagCacheKey, getCachedDiag, setCachedDiag } from '../src/agents/tech-expert.js';
import { priceCacheKey, cachedMatches } from '../src/agents/pricing-agent.js';

const pricingSrc = readFileSync('src/agents/pricing-agent.js', 'utf8');
const techSrc = readFileSync('src/agents/tech-expert.js', 'utf8');

function fakeKv() {
  const m = new Map();
  return {
    m,
    async get(k, type) {
      if (!m.has(k)) return null;
      return type === 'json' ? JSON.parse(m.get(k)) : m.get(k);
    },
    async put(k, v) { m.set(k, String(v)); },
  };
}

const basePrompt = { brand: 'Oppo', modelName: 'A15', fault: 'الشريحة مش بتتقرأ', desc: '', lang: 'ar' };

test('مفتاح التشخيص: نفس الجهاز والعطل = نفس المفتاح — والعيب أو اللغة مختلفة = مفتاح مختلف', () => {
  const a = diagCacheKey(basePrompt);
  assert.ok(a);
  assert.equal(a, diagCacheKey({ ...basePrompt, desc: 'المشكلة حصلت فجأة' }), 'same fault must share across descriptions');
  assert.notEqual(a, diagCacheKey({ ...basePrompt, fault: 'البطارية والشحن' }));
  assert.notEqual(a, diagCacheKey({ ...basePrompt, lang: 'en' }));
});

test('مفتاح الميزات بيتحدد بالميزة نفسها (desc) — مش اسم عام', () => {
  const f1 = { ...basePrompt, fault: 'ميزة أو إعداد مش عارف أشغّله', desc: 'النسخ الاحتياطي' };
  const f2 = { ...basePrompt, fault: 'ميزة أو إعداد مش عارف أشغّله', desc: 'وضع الاقتصاد في البطارية' };
  assert.notEqual(diagCacheKey(f1), diagCacheKey(f2));
  assert.equal(diagCacheKey(f1), diagCacheKey({ ...f1, desc: 'النسخ الاحتياطي' }));
});

test('كاش التشخيص: قراءة وكتابة جولة كاملة + التزميزات (صور/متابعة) بتمنع الكاش', async () => {
  const kv = fakeKv();
  const ctx = { isFirstReply: true, env: { FEEDBACK: kv }, rawMessages: [{ role: 'user', text: 'الشريحة مش بتتقرأ' }], promptInput: basePrompt };
  assert.equal(await getCachedDiag(ctx), null, 'empty cache = miss');
  await setCachedDiag(ctx, 'نوع: عطل\nس: تراب\nح: نظف');
  assert.equal(await getCachedDiag(ctx), 'نوع: عطل\nس: تراب\nح: نظف', 'round-trip must hit');

  const withImage = { ...ctx, rawMessages: [{ role: 'user', text: 'x', media: { data: 'AAAA' } }] };
  assert.equal(await getCachedDiag(withImage), null, 'images must bypass cache');

  const followup = { ...ctx, isFirstReply: false };
  assert.equal(await getCachedDiag(followup), null, 'follow-ups are conversation-specific');

  const otherFault = { ...ctx, promptInput: { ...basePrompt, fault: 'البطارية والشحن' } };
  assert.equal(await getCachedDiag(otherFault), null, 'different fault must miss');
});

test('مفتاح الأسعار: الموديل + القطعة — مش نص سؤال العميل', () => {
  const q1 = { brand: 'Oppo', modelName: 'A15', fault: 'الشريحة مش بتتقرأ', desc: '', lastText: 'هيكلفني كام؟', lastBotText: 'الحل النهائي هو تغيير بيت الشريحة' };
  const q2 = { brand: 'Oppo', modelName: 'A15', fault: 'الشريحة مش بتتقرأ', desc: '', lastText: 'الموضوع ده بكام', lastBotText: 'غيّر بيت الشريحة' };
  assert.equal(priceCacheKey(q1), priceCacheKey(q2), 'same part+model must share across customers');
  assert.notEqual(priceCacheKey(q1), priceCacheKey({ ...q1, modelName: 'A16' }));
});

test('التحقق عند القراءة: أسماء الأجزاء المخزنة لازم تطابق القطعة المطلوبة', () => {
  const res = { parts: [['بيت الشريحة', []]] };
  assert.ok(cachedMatches('بيت الشريحة', res));
  assert.ok(!cachedMatches('الشاشة', res), 'screen request must not accept tray prices');
});

test('مدة الكاش 12 ساعة للاثنين + الكاش مشترك لكل العملاء (KV FEEDBACK)', () => {
  assert.ok(pricingSrc.includes('PRICE_TTL = 60 * 60 * 12'), 'price cache must be 12h');
  assert.ok(techSrc.includes('DIAG_TTL = 60 * 60 * 12'), 'diagnosis cache must be 12h');
  assert.ok(techSrc.includes('setCachedDiag(ctx, raw)'), 'diagnosis must be stored after the zero-error gate');
});
