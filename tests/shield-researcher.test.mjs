// اختبارات الباحث: محللات المصادر + التقطيع لقواعد الكشف (بيانات جاهزة — بدون شبكة)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseKev, parseUrlhaus, parseOpenPhish, parseNvd, distillRules } from '../src/shield/researcher.js';

test('kev: recent exploited vulns kept, old filtered', () => {
  const json = {
    vulnerabilities: [
      { cveID: 'CVE-2026-1111', vendorProject: 'Acme', product: 'PhoneOS', shortDescription: 'RCE in dialer', dateAdded: '2026-12-18' },
      { cveID: 'CVE-2020-0001', vendorProject: 'Old', product: 'Thing', shortDescription: 'ancient', dateAdded: '2020-01-01' }
    ]
  };
  const since = Date.parse('2026-12-15');
  const out = parseKev(json, since);
  assert.equal(out.length, 1);
  assert.equal(out[0].title.startsWith('CVE-2026-1111'), true);
  assert.equal(out[0].severity, 'critical');
  assert.ok(out[0].defense.includes('Acme'));
});

test('urlhaus: malware URLs produce threats + abusive-TLD rules', () => {
  const urls = [];
  for (let i = 0; i < 12; i++) urls.push({ url: 'http://bad' + i + '.xyz/pay.php', threat: 'malware_download' });
  urls.push({ url: 'http://ok.example.com/', threat: '' });
  const r = parseUrlhaus({ urls });
  assert.ok(r.threats.length >= 1);
  assert.ok(r.rules.some((x) => x.kind === 'tld' && x.value === 'xyz'), 'abusive TLD rule expected');
});

test('openphish: lure-word rules + phishing wave threat', () => {
  const lines = [];
  for (let i = 0; i < 6; i++) lines.push('https://login-verify' + i + '.example-site.top/secure/login');
  lines.push('https://unrelated.example.org/');
  lines.push('not a url');
  const r = parseOpenPhish(lines.join('\n'));
  assert.ok(r.threats.some((t) => t.type === 'phishing'));
  assert.ok(r.rules.some((x) => x.kind === 'keyword' && x.value === 'login'), 'lure keyword rule expected');
});

test('nvd: entries mapped to threat knowledge', () => {
  const json = {
    vulnerabilities: [{
      cve: {
        id: 'CVE-2026-2222',
        descriptions: [{ lang: 'en', value: 'Privilege escalation in Android WebView' }],
        metrics: { cvssMetricV31: [{ cvssData: { baseSeverity: 'HIGH' } }] }
      }
    }]
  };
  const out = parseNvd(json);
  assert.equal(out.length, 1);
  assert.equal(out[0].severity, 'high');
  assert.ok(out[0].title.includes('CVE-2026-2222'));
});

test('distill: keyword rules only for phishing/scam, no junk', () => {
  const rules = distillRules([
    { title: 'Whatsapp gold prize scam wave', type: 'scam', source: 'ai' },
    { title: 'with from that', type: 'phishing', source: 'ai' },
    { title: 'CVE-2026-1 RCE', type: 'vulnerability', source: 'nvd' }
  ]);
  assert.ok(rules.length >= 1);
  assert.ok(rules.every((r) => r.kind === 'keyword' && r.value.length >= 5), 'rules must be meaningful keywords');
  assert.ok(!rules.some((r) => r.value === 'with' || r.value === 'from'), 'stop words excluded');
});
