import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleZimilChat } from '../src/zimil.js';

function fakeEnv(url = 'https://zimil.example/guest') {
  return { ZIMIL_GUEST_URL: url };
}
function req(body) {
  return new Request('https://site.example/api/zimil-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.1' },
    body: JSON.stringify(body)
  });
}

test('zimil: forwards message and returns reply (several reply shapes)', async () => {
  const realFetch = globalThis.fetch;
  let sent = null;
  globalThis.fetch = async (url, opts) => {
    sent = JSON.parse(opts.body);
    return { ok: true, status: 200, json: async () => ({ reply: 'أهلاً! ده رد Zimil.' }) };
  };
  try {
    const res = await handleZimilChat(req({ message: 'ازيك؟' }), fakeEnv());
    const j = await res.json();
    assert.equal(res.status, 200);
    assert.equal(sent.message, 'ازيك؟');
    assert.equal(j.reply, 'أهلاً! ده رد Zimil.');
  } finally { globalThis.fetch = realFetch; }
});

test('zimil: repeated question hits the cache (one upstream call)', async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return { ok: true, status: 200, json: async () => ({ response: 'رد ثاني' }) };
  };
  try {
    await handleZimilChat(req({ message: 'سؤال متكرر' }), fakeEnv());
    const res2 = await handleZimilChat(req({ message: 'سؤال متكرر' }), fakeEnv());
    const j2 = await res2.json();
    assert.equal(calls, 1);
    assert.equal(j2.cached, true);
    assert.equal(j2.reply, 'رد ثاني'); // شكل response كمان مقبول
  } finally { globalThis.fetch = realFetch; }
});

test('zimil: message over 600 chars rejected politely', async () => {
  const res = await handleZimilChat(req({ message: 'أ'.repeat(601) }), fakeEnv());
  const j = await res.json();
  assert.equal(res.status, 400);
  assert.equal(j.code, 'too_long');
  assert.ok(/600/.test(j.error));
});

test('zimil: upstream 429 maps to a friendly Arabic rate message', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
  try {
    const res = await handleZimilChat(req({ message: 'هلوة' }), fakeEnv());
    const j = await res.json();
    assert.equal(res.status, 429);
    assert.equal(j.code, 'rate');
    assert.ok(/استنى/.test(j.error));
  } finally { globalThis.fetch = realFetch; }
});

test('zimil: upstream down / network error / missing secret = honest sleeping message', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('net down'); };
  try {
    const res = await handleZimilChat(req({ message: 'مرحبا' }), fakeEnv());
    assert.equal(res.status, 502);
    const res2 = await handleZimilChat(req({ message: 'مرحبا' }), fakeEnv(''));
    const j2 = await res2.json();
    assert.equal(res2.status, 503);
    assert.ok(/نايمة/.test(j2.error));
  } finally { globalThis.fetch = realFetch; }
});
