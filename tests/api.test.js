// اختبارات قراءة الجسم المحدود: src/api.js (readJsonLimited / bodyError)
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readJsonLimited, bodyError, jsonResponse } from '../src/api.js';

test('readJsonLimited يقرأ JSON عادي وجسم فاضي', async () => {
  const req = new Request('http://x/api', { method: 'POST', body: JSON.stringify({ a: 1 }) });
  assert.deepEqual(await readJsonLimited(req), { a: 1 });
  const empty = new Request('http://x/api', { method: 'GET' });
  assert.deepEqual(await readJsonLimited(empty), {});
});

test('readJsonLimited يقطع الجسم الزايد بخطأ size', async () => {
  const big = new Request('http://x/api', { method: 'POST', body: 'x'.repeat(100) });
  await assert.rejects(() => readJsonLimited(big, 10), (e) => e.code === 'size');
});

test('readJsonLimited يرفض Content-Length المزوّر الكبير', async () => {
  const req = new Request('http://x/api', {
    method: 'POST',
    headers: { 'Content-Length': '99999999' },
    body: '{}'
  });
  await assert.rejects(() => readJsonLimited(req, 10), (e) => e.code === 'size');
});

test('bodyError: size → 413، والباقي 400', async () => {
  const sizeRes = bodyError({ code: 'size' }, { error: 'x' });
  assert.equal(sizeRes.status, 413);
  const badRes = bodyError(new Error('nope'), { error: 'x' });
  assert.equal(badRes.status, 400);
  assert.deepEqual((await badRes.json()), { error: 'x' });
});

test('jsonResponse يرجع JSON بلا كاش', async () => {
  const res = jsonResponse({ ok: true });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual((await res.json()), { ok: true });
});
