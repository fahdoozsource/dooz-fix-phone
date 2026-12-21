// اختبارات الباحث: محللات المصادر + التقطيع لقواعد الكشف (بيانات جاهزة — بدون شبكة)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseKevText, parseUrlhausText, parseOpenPhish, parseNvd, distillRules, mergeTranslations } from '../src/shield/researcher.js';

test('kev: recent exploited vulns kept, old filtered (text scan)', () => {
  const text = JSON.stringify({
    vulnerabilities: [
      { cveID: 'CVE-2026-1111', vendorProject: 'Acme', product: 'PhoneOS', vulnerabilityName: 'RCE', dateAdded: '2026-12-18', shortDescription: 'RCE in dialer' },
      { cveID: 'CVE-2020-0001', vendorProject: 'Old', product: 'Thing', vulnerabilityName: 'X', dateAdded: '2020-01-01', shortDescription: 'ancient' }
    ]
  });
  const since = Date.parse('2026-12-15');
  const out = parseKevText(text, since);
  assert.equal(out.length, 1);
  assert.equal(out[0].title.startsWith('CVE-2026-1111'), true);
  assert.equal(out[0].severity, 'critical');
  assert.ok(out[0].defense.includes('Acme'));
});

test('urlhaus: malware URLs produce threats + abusive-TLD rules (text scan)', () => {
  const entries = [];
  for (let i = 0; i < 12; i++) entries.push(JSON.stringify({ id: String(i), url: 'http://bad' + i + '.xyz/pay.php', url_status: 'online', threat: 'malware_download' }));
  entries.push(JSON.stringify({ id: 'x', url: 'http://ok.example.com/', url_status: 'online', threat: '' }));
  const r = parseUrlhausText('{"urls":[' + entries.join(',') + ']}');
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


test('translate: mergeTranslations merges bilingual fields by index and keeps originals', () => {
  const items = [
    { title: 'CVE-1: X', what: 'English text', defense: 'حدّث فورًا' },
    { title: 'Malware URL', what: 'Arabic text', defense: 'احجب' }
  ];
  mergeTranslations(items, [
    { i: 0, title_ar: 'س١', title_en: 'T1', what_ar: 'وصف', what_en: 'Desc', defense_ar: 'دفاع', defense_en: 'Defend' },
    { i: 1, title_ar: 'س٢' },
    { i: 9, title_ar: 'خارج النطاق' }
  ]);
  assert.equal(items[0].title_ar, 'س١');
  assert.equal(items[0].what_en, 'Desc');
  assert.equal(items[0].defense_en, 'Defend');
  assert.equal(items[0].title, 'CVE-1: X'); // الأصل محفوظ
  assert.equal(items[1].title_ar, 'س٢');
  assert.equal(items[1].what_en, undefined); // اللي مش موجود ما يتضافش
  assert.equal(items.length, 2); // رقم خارج النطاق بيتجاهل
});
