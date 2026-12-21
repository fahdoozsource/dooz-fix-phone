// اختبارات فحص الروابط (محرك الشيلد المنهجي)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { urlFindings, isBlockedHost, scanUrl } from '../src/shield/urlScanner.js';

const keys = (r) => r.findings.map((f) => f.key).sort();

test('url: clean official link has no red flags', () => {
  const r = urlFindings('https://www.google.com/search?q=hello');
  assert.equal(r.ok, true);
  const risky = r.findings.filter((f) => f.weight >= 15);
  assert.deepEqual(risky, [], 'official google link must be free of red flags');
});

test('url: brand impersonation + lure words = phishing evidence', () => {
  const r = urlFindings('https://accounts-google.com/login/verify');
  assert.ok(keys(r).includes('brand-impersonation'), 'must flag brand impersonation');
  assert.ok(r.attackTypes.includes('phishing'));
  const total = r.findings.reduce((s, f) => s + f.weight, 0);
  assert.ok(total >= 25, 'must reach at least suspicious score, got ' + total);
});

test('url: IP host is flagged', () => {
  const r = urlFindings('http://192.168.1.10:8080/admin');
  assert.ok(keys(r).includes('ip-host'));
  assert.ok(keys(r).includes('odd-port'));
});

test('url: punycode/homoglyph lookalike is flagged', () => {
  const r = urlFindings('https://xn--ggle-mqa.com/signin');
  assert.ok(keys(r).includes('homoglyph'), 'punycode must be flagged');
  assert.ok(r.attackTypes.includes('homoglyph'));
});

test('url: user-info trick is flagged', () => {
  const r = urlFindings('https://google.com@evil.example.net/x');
  assert.ok(keys(r).includes('userinfo'));
});

test('url: open-redirect parameter to another domain is flagged', () => {
  const r = urlFindings('https://example.com/out?redirect=https://other.example.org/x');
  assert.ok(keys(r).includes('open-redirect'));
  assert.ok(r.attackTypes.includes('open-redirect'));
});

test('url: non-http scheme is dangerous', () => {
  const r = urlFindings('data:text/html;base64,PHNjcmlwdD4=');
  assert.ok(keys(r).includes('bad-scheme'));
});

test('url: invalid input handled without crash', () => {
  const r = urlFindings('not a url at all');
  assert.equal(r.ok, false);
  assert.ok(keys(r).includes('bad-url'));
});

test('ssrf guard: internal hosts are blocked', () => {
  for (const h of ['localhost', '127.0.0.1', '10.0.0.5', '192.168.1.1', '169.254.169.254', '172.16.0.1', '[::1]', 'x.internal']) {
    assert.equal(isBlockedHost(h), true, h + ' must be blocked');
  }
  assert.equal(isBlockedHost('www.google.com'), false);
});

test('scanUrl: external threat rules add evidence', async () => {
  const rules = [{ kind: 'host', value: 'evil-host', note: 'test', severity: 'high', source: 'unit' }];
  const v = await scanUrl('https://evil-host.example.com/x', { rules });
  assert.ok(v.findings.some((f) => f.key === 'rule-host'), 'researcher rule must apply');
  assert.ok(['suspicious', 'dangerous'].includes(v.verdict));
});

test('scanUrl: probe blocked target returns ssrf finding (no fetch)', async () => {
  const v = await scanUrl('http://127.0.0.1/admin', { probe: true, fetchFn: () => { throw new Error('must not fetch'); } });
  assert.ok(v.findings.some((f) => f.key === 'ssrf-blocked'), 'SSRF target must be detected without any fetch');
});
