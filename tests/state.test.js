// اختبارات حالة التعلم والجلسات: src/kb.js و src/agents/watchdog.js
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { sanitizeLearn, planOutcome, buildKbText, findProven } from '../src/kb.js';
import { signSession, verifySession, safeEqual, IP_DAILY } from '../src/agents/watchdog.js';
import { QuotaDO } from '../src/quota-do.js';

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

// ===== SESSION_SECRET المخصص =====
test('SESSION_SECRET المخصص يتفوّق على مفتاح جيميناي', async () => {
  const cfg = { GEMINI_API_KEY: 'g', SESSION_SECRET: 's' };
  const t = await signSession(cfg, '1.2.3.4');
  assert.equal(await verifySession(cfg, '1.2.3.4', t), true);
  // توكن قديم موقّع بمفتاح جيميناي ما يعديش بعد تفعيل السر المخصص
  const tOld = await signSession({ GEMINI_API_KEY: 'g' }, '1.2.3.4');
  assert.equal(await verifySession(cfg, '1.2.3.4', tOld), false);
});

// ===== QuotaDO (العدّاد الذري) =====
class FakeStorage {
  constructor() { this.map = new Map(); this.alarmAt = null; }
  async get(k) { return this.map.get(k); }
  async put(k, v) { this.map.set(k, v); }
  async deleteAll() { this.map.clear(); }
  async setAlarm(t) { this.alarmAt = t; }
}

test('QuotaDO يحجب بعد IP_DAILY hits بالظبط (بدون ضياع في التزامن)', async () => {
  const dof = new QuotaDO({ storage: new FakeStorage() });
  const hit = () => dof.fetch(new Request('http://q/hit', { method: 'POST' }));
  const status = async () => (await dof.fetch(new Request('http://q/status'))).json();

  for (let i = 0; i < IP_DAILY; i++) await hit();
  const st = await status();
  assert.equal(st.blocked, true);
  assert.equal(st.n, IP_DAILY);
});

test('QuotaDO نافذة جديدة بتتصفّر العدّاد', async () => {
  const storage = new FakeStorage();
  const dof = new QuotaDO({ storage });
  await dof.fetch(new Request('http://q/hit', { method: 'POST' }));
  // اصطناع انتهاء النافذة
  await storage.put('day', { n: 5, until: Date.now() - 1000 });
  const st = await (await dof.fetch(new Request('http://q/status'))).json();
  assert.equal(st.blocked, false);
  assert.equal(st.n, 0);
});

test('QuotaDO alarm بيمسح السجل المنتهي بس (النشيف ما يتمسحش)', async () => {
  const storage = new FakeStorage();
  const dof = new QuotaDO({ storage });
  await dof.fetch(new Request('http://q/hit', { method: 'POST' }));
  await dof.alarm(); // النافذة لسه شغالة: يفضل ويوجّه إنذار جديد
  assert.ok(await storage.get('day'));
  await storage.put('day', { n: 5, until: Date.now() - 1000 }); // انتهت
  await dof.alarm();
  assert.equal(await storage.get('day'), undefined);
});
