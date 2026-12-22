import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getVersionInfo } from '../src/version.js';

function fakeEnv() {
  const kv = new Map();
  return {
    FEEDBACK: {
      get: async (k) => (kv.has(k) ? kv.get(k) : null),
      put: async (k, v) => { kv.set(k, v); }
    }
  };
}

test('version: returns brain info + app release from GitHub (via cache)', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      name: 'v7.1.0', tag_name: 'apk-latest', published_at: '2026-12-20T10:00:00Z', body: 'تحديث كبير',
      assets: [{ name: 'DooZ-FIX-PHONE.apk', browser_download_url: 'https://github.com/x/DooZ-FIX-PHONE.apk' }]
    })
  });
  try {
    const v = await getVersionInfo(fakeEnv());
    assert.equal(v.app.version, 'v7.1.0');
    assert.equal(v.app.publishedAt, '2026-12-20T10:00:00Z');
    assert.ok(/DooZ-FIX-PHONE\.apk$/.test(v.app.apkUrl));
    assert.ok(v.brain.version && Array.isArray(v.brain.notes_ar) && Array.isArray(v.brain.notes_en));
    assert.ok(v.checkedAt > 0);
  } finally { globalThis.fetch = realFetch; }
});

test('version: honest fallback to the standard apk-latest link when GitHub fails', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('network down'); };
  try {
    const v = await getVersionInfo(fakeEnv());
    assert.equal(v.app.version, null);
    assert.equal(v.app.publishedAt, null);
    assert.ok(/releases\/download\/apk-latest\//.test(v.app.apkUrl));
  } finally { globalThis.fetch = realFetch; }
});

test('version: cache prevents a second GitHub call', async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return { ok: true, json: async () => ({ name: 'v7.1.0', published_at: '2026-12-20T10:00:00Z', assets: [] }) };
  };
  try {
    const env = fakeEnv();
    await getVersionInfo(env);
    await getVersionInfo(env);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = realFetch; }
});
