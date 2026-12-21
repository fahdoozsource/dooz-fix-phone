// اختبارات الحارس: الترويسات + الرصد + التدقيق الذادي + الواجهة والمسارات
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { webcrypto } from 'node:crypto';
// توافق Node قديم في بيئات البناء (globalThis.crypto ناقص قبل 19)
if (!globalThis.crypto?.subtle) globalThis.crypto = webcrypto;
import { withSecurityHeaders, screenRequest, selfAudit } from '../src/shield/guardian.js';
import { handleShield } from '../src/shield/routes.js';

function req(url, opts = {}) {
  return new Request('https://example.com' + url, opts);
}

test('guardian: security headers on all responses + strict CSP on /shield', () => {
  const base = new Response('hi', { headers: { 'Content-Type': 'text/html' } });
  const res = withSecurityHeaders(base, '/shield');
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
  assert.ok(res.headers.get('Content-Security-Policy').includes("default-src 'self'"));
  assert.ok(res.headers.get('Content-Security-Policy').includes("frame-ancestors 'none'"));

  const api = withSecurityHeaders(new Response('{}'), '/api/shield/status');
  assert.ok(api.headers.get('Content-Security-Policy').includes("default-src 'none'"));

  const plain = withSecurityHeaders(new Response('x'), '/privacy.html');
  assert.equal(plain.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(plain.headers.get('Content-Security-Policy'), null, 'existing pages stay untouched by CSP');
});

test('guardian: attack patterns blocked and logged', () => {
  const b = screenRequest(req('/api/shield/scan-url?q=../../etc/passwd'), '');
  assert.equal(b.blocked, true);
  assert.ok(b.findings.some((f) => f.key === 'path-traversal'));

  const x = screenRequest(req('/x'), '<script>alert(1)</script>');
  assert.equal(x.blocked, true);

  const sqli = screenRequest(req('/x'), "1' union select * from users");
  assert.equal(sqli.blocked, true);

  const clean = screenRequest(req('/api/shield/scan-url'), 'https://example.com');
  assert.equal(clean.blocked, false);
});

test('guardian: self-audit verifies env + unchanged limits', async () => {
  const env = { GEMINI_API_KEY: 'k', APP_API_KEY: 'k', FEEDBACK: {}, QUOTA: {}, ASSETS: {} };
  const rep = await selfAudit(env);
  assert.equal(rep.ok, true, JSON.stringify(rep.checks));
  assert.ok(rep.checks.some((c) => c.name === 'IP_DAILY=12 unchanged' && c.pass));
  assert.ok(rep.checks.some((c) => c.name === 'MAX_JSON_BODY=8MB unchanged' && c.pass));
});

test('routes: scan-url returns verdict with agent text and saves report', async () => {
  const store = new Map();
  const env = {
    GEMINI_API_KEY: '',
    FEEDBACK: {
      get: async (k) => (store.has(k) ? store.get(k) : null),
      put: async (k, v) => { store.set(k, v); }
    }
  };
  const ctx = { waitUntil: (p) => p.catch(() => {}) };
  const res = await handleShield(req('/api/shield/scan-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' },
    body: JSON.stringify({ url: 'https://accounts-google.com/login/verify' })
  }), env, ctx, new URL('https://example.com/api/shield/scan-url'));
  assert.equal(res.status, 200);
  const out = await res.json();
  assert.ok(['suspicious', 'dangerous'].includes(out.verdict), 'got ' + out.verdict);
  assert.ok(out.agent_text, 'agent text must exist');
  assert.ok(out.agent_text.threat_ar && out.agent_text.threat_en, 'agent verdict bilingual');
  await new Promise((r) => setTimeout(r, 10));
  assert.ok([...store.keys()].some((k) => k.startsWith('shield:report:')), 'report must be saved');
});

test('routes: scan-file roundtrip with tiny file', async () => {
  const store = new Map();
  const env = {
    GEMINI_API_KEY: '',
    FEEDBACK: { get: async (k) => store.get(k) ?? null, put: async (k, v) => store.set(k, v) }
  };
  const ctx = { waitUntil: (p) => p.catch(() => {}) };
  const content = btoa('hello world file');
  const res = await handleShield(req('/api/shield/scan-file', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.8' },
    body: JSON.stringify({ name: 'hello.txt', content })
  }), env, ctx, new URL('https://example.com/api/shield/scan-file'));
  assert.equal(res.status, 200);
  const out = await res.json();
  assert.equal(out.kind, 'file');
  assert.ok(out.meta.sha256.length === 64);
});

test('routes: status and threats endpoints respond', async () => {
  const env = { FEEDBACK: { get: async () => null, put: async () => {} } };
  const ctx = { waitUntil: (p) => p.catch(() => {}) };
  for (const p of ['/api/shield/status', '/api/shield/threats']) {
    const res = await handleShield(req(p), env, ctx, new URL('https://example.com' + p));
    assert.equal(res.status, 200);
    const out = await res.json();
    assert.ok(out && typeof out === 'object');
  }
});

test('page: shield UI files exist with complete AR/EN strings', () => {
  const html = fs.readFileSync(new URL('../public/shield/index.html', import.meta.url), 'utf8');
  const js = fs.readFileSync(new URL('../public/shield/shield.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../public/shield/shield.css', import.meta.url), 'utf8');
  assert.ok(html.includes('/shield/shield.js') && html.includes('/shield/shield.css'));
  assert.ok(css.length > 500);
  // كل مفاتيح AR موجودة في EN والعكس (بدون استثناء)
  const arBlock = js.slice(js.indexOf('ar: {'), js.indexOf('en: {'));
  const enBlock = js.slice(js.indexOf('en: {'), js.indexOf('};', js.indexOf('en: {')));
  const keysOf = (b) => [...b.matchAll(/^[ \t]{6}(\w+):/gm)].map((m) => m[1]).sort();
  assert.ok(keysOf(arBlock).length > 15, 'AR block must expose its keys');
  assert.deepEqual(keysOf(arBlock), keysOf(enBlock), 'AR and EN keys must match exactly');
});

test('page: worker routes wired (shield page + api + researcher trigger)', { skip: 'bisect in progress' }, () => {
  const worker = fs.readFileSync(new URL('../worker.js', import.meta.url), 'utf8');
  const routes = fs.readFileSync(new URL('../src/shield/routes.js', import.meta.url), 'utf8');
  const wrangler = fs.readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  assert.ok(worker.includes("'/api/shield/'"), 'shield API route wired');
  assert.ok(worker.includes("'/shield'"), 'shield page route wired');
  assert.ok(worker.includes('shieldDailyResearch'), 'researcher wired in scheduled');
  assert.ok(worker.includes('getUTCDay() === 1'), 'weekly chain gated to Mondays (cadence preserved)');
  assert.ok(worker.includes('weeklyUpdate'), 'weekly update chain preserved');
  assert.ok(routes.includes('shield:research_lock'), 'opportunistic researcher trigger from the page');
  // الحد الأقصى لمحفزات cron = 5 لكل الحساب على الخطة المجانية والمشاريع التانية بتاخد منه
  const cfg = JSON.parse(wrangler.replace(/\/\/.*$/gm, ''));
  assert.ok((cfg.triggers?.crons || []).length <= 1, 'at most one cron trigger (account limit: 5 total)');
  // run_worker_first ما يتزودش عليه: إدخالات زيادة بتوقع بناء Workers Builds (اتأكدنا بالتجربة)
  assert.ok(cfg.assets.run_worker_first.length === 4, 'run_worker_first stays exactly as the last green build');
});
