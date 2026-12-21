// اختبارات فحص الملفات/APK: بناء ZIP/APK اصطناعي داخل الاختبار (بصمة + صلاحيات + سلاسل DEX)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
// توافق Node قديم في بيئات البناء (globalThis.crypto ناقص قبل 19)
if (!globalThis.crypto?.subtle) globalThis.crypto = webcrypto;
import { scanFile, scanApkParts, parseZip, extractPermissionStrings, dexStrings, sha256Hex } from '../src/shield/fileScanner.js';
import { createRequire } from 'node:module';

// بناء ZIP مينيمال (stored) — الكود ما بيتحققش من CRC فعلًا
function buildZip(entries) {
  const enc = new TextEncoder();
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const data = e.data instanceof Uint8Array ? e.data : new Uint8Array(e.data);
    const lh = new Uint8Array(30 + name.length);
    const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(8, 0, true); // stored
    dv.setUint32(14, 0, true);
    dv.setUint32(18, data.length, true);
    dv.setUint32(22, data.length, true);
    dv.setUint16(26, name.length, true);
    lh.set(name, 30);
    locals.push(lh, data);

    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, 0, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    ch.set(name, 46);
    centrals.push(ch);
    offset += lh.length + data.length;
  }
  const cdSize = centrals.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const all = [...locals, ...centrals, eocd];
  const total = all.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}

function utf16le(str) {
  const out = new Uint8Array(str.length * 2);
  for (let i = 0; i < str.length; i++) { out[i * 2] = str.charCodeAt(i) & 0xff; out[i * 2 + 1] = str.charCodeAt(i) >> 8; }
  return out;
}

function concat(...arrs) {
  const total = arrs.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}

const MANIFEST = concat(utf16le('AXML-header android.permission.SEND_SMS android.permission.RECEIVE_BOOT_COMPLETED com.example.app.permission.CUSTOM_ONE'));

test('zip: central directory parsing finds manifest/dex/certs', async () => {
  const zip = buildZip([
    { name: 'AndroidManifest.xml', data: MANIFEST },
    { name: 'classes.dex', data: new TextEncoder().encode('dex\n035 hello Runtime.getRuntime().exec https://1.2.3.4/gate') },
    { name: 'META-INF/CERT.RSA', data: new Uint8Array([1, 2, 3, 4]) },
    { name: 'lib/arm64-v8a/libx.so', data: new Uint8Array([0x7f, 0x45, 0x4c, 0x46]) }
  ]);
  const z = await parseZip(zip);
  assert.equal(z.isZip, true);
  assert.ok(z.manifest && z.manifest.length, 'manifest must be extracted');
  assert.equal(z.dex.length, 1);
  assert.equal(z.certs.length, 1);
  assert.equal(z.hasLib, true);
});

test('apk: high-risk permissions + danger strings = dangerous (trojan)', async () => {
  const apk = buildZip([
    { name: 'AndroidManifest.xml', data: MANIFEST },
    { name: 'classes.dex', data: new TextEncoder().encode('dex\n035 Runtime.getRuntime().exec pm install /system/bin/su') },
    { name: 'META-INF/CERT.RSA', data: new Uint8Array([9, 9]) }
  ]);
  const v = await scanFile(apk, 'bad.apk', {});
  assert.equal(v.meta.apk, true);
  assert.ok(v.meta.permissions.some((p) => p.endsWith('SEND_SMS')), 'SEND_SMS must be detected');
  assert.ok(['dangerous'].includes(v.verdict), 'expected dangerous, got ' + v.verdict + ' score=' + v.score);
  assert.ok(v.attack_types.some((t) => t.id === 'trojan'), 'SMS + exec = trojan');
  assert.ok(v.meta.sha256 && v.meta.sha256.length === 64);
});

test('apk: benign app stays clean', async () => {
  const apk = buildZip([
    { name: 'AndroidManifest.xml', data: utf16le('AXML android.permission.INTERNET') },
    { name: 'classes.dex', data: new TextEncoder().encode('dex\n035 com.example.ui.MainActivity kotlinx') },
    { name: 'META-INF/CERT.RSA', data: new Uint8Array([7, 7]) }
  ]);
  const v = await scanFile(apk, 'good.apk', {});
  assert.equal(v.verdict, 'clean', 'benign app must be clean, got ' + v.verdict + ' score=' + v.score);
});

test('permissions: utf16le extraction finds both android and custom permissions', () => {
  const perms = extractPermissionStrings(MANIFEST);
  assert.ok(perms.includes('ANDROID.PERMISSION.SEND_SMS'));
  assert.ok(perms.includes('ANDROID.PERMISSION.RECEIVE_BOOT_COMPLETED'));
  assert.ok(perms.includes('COM.EXAMPLE.APP.PERMISSION.CUSTOM_ONE'));
});

test('dex: dangerous string families are detected', () => {
  const { danger, urls } = dexStrings(new TextEncoder().encode('x frida y https://203.0.113.9/c z getImei w'));
  const keys = danger.map((d) => d.key);
  assert.ok(keys.includes('hook-tool'));
  assert.ok(keys.includes('raw-ip-url'));
  assert.ok(keys.includes('id-harvest'));
  assert.ok(urls.some((u) => u.includes('203.0.113.9')));
});

test('file: standalone dex flagged as riskware', async () => {
  const v = await scanFile(new TextEncoder().encode('dex\n035 nothing bad'), 'x.dex', {});
  assert.ok(v.findings.some((f) => f.key === 'standalone-dex'));
  assert.ok(['suspicious', 'dangerous'].includes(v.verdict));
});

test('file: unknown type handled safely', async () => {
  const v = await scanFile(new Uint8Array([1, 2, 3, 4, 5]), 'x.bin', {});
  assert.ok(v.findings.some((f) => f.key === 'unknown-type'));
});

test('file: sha256 deterministic', async () => {
  const a = await sha256Hex(new Uint8Array([1, 2, 3]));
  const b = await sha256Hex(new Uint8Array([1, 2, 3]));
  assert.equal(a, b);
  assert.equal(a.length, 64);
});

test('file: researcher rules add findings', async () => {
  const apk = buildZip([
    { name: 'AndroidManifest.xml', data: utf16le('AXML android.permission.INTERNET') },
    { name: 'classes.dex', data: new TextEncoder().encode('dex\n035 evil-signature-string') },
    { name: 'META-INF/CERT.RSA', data: new Uint8Array([1]) }
  ]);
  const v = await scanFile(apk, 'x.apk', { rules: [{ kind: 'string', value: 'evil-signature-string', note: 'unit', severity: 'high', source: 'unit' }] });
  assert.ok(v.findings.some((f) => f.key === 'rule-string'));
});


test('apk-parts: client-extracted parts verdict == full scan (same evidence & score)', async () => {
  const apk = buildZip([
    { name: 'AndroidManifest.xml', data: MANIFEST },
    { name: 'classes.dex', data: concat(utf16le('Lcom/x; Runtime.getRuntime().exec pm install https://evil.example.com/c2')) },
    { name: 'META-INF/CERT.RSA', data: new Uint8Array([1, 2, 3]) },
    { name: 'lib/arm64-v8a/libx.so', data: new Uint8Array([0x7f, 0x45]) }
  ]);
  const zip = await parseZip(apk);
  const parts = {
    size: apk.length,
    sha256: await sha256Hex(apk),
    entries: zip.entries.map((e) => e.name),
    entryCount: zip.entries.length,
    hasLib: zip.hasLib,
    manifest: zip.manifest,
    dex: zip.dex.map((d) => ({ name: d.name, data: d.data })),
    certs: zip.certs.map((c) => ({ name: c.name, data: c.data }))
  };
  const full = await scanFile(apk, 'v1.apk');
  const part = await scanApkParts(parts, 'v1.apk');
  assert.equal(part.verdict, full.verdict);
  assert.equal(part.score, full.score);
  assert.equal(part.meta.sampled, true);
  assert.equal(full.meta.sampled, false);
  assert.equal(part.meta.sha256, full.meta.sha256);
  assert.equal(part.meta.sha256_source, 'client-local');
  assert.ok(part.meta.permissions.some((p) => p.endsWith('SEND_SMS')));
  const keys = (v) => v.evidence.map((e) => e.key).sort();
  assert.deepEqual(keys(part).filter((k) => k !== 'sampled-scan'), keys(full));
});

test('apk-parts: honest labeling when no client sha256', async () => {
  const part = await scanApkParts({ size: 100, entries: ['a'], manifest: MANIFEST, dex: [{ name: 'classes.dex', data: new Uint8Array(10) }] }, 'x.apk');
  assert.equal(part.meta.sha256, 'غير متاح');
  assert.equal(part.meta.sha256_source, 'unavailable');
});

test('apkExtract: browser extractor round-trips (manifest/dex/certs/sha256/hasLib)', async () => {
  const require = createRequire(import.meta.url);
  require('../public/shield/apkExtract.js'); // يحمّل القارئ (CJS أو ESM — الاتنين بيظبطوا)
  const { extractApkParts } = globalThis.DoozApkExtract;
  const apk = buildZip([
    { name: 'AndroidManifest.xml', data: MANIFEST },
    { name: 'classes.dex', data: concat(utf16le('hello https://cdn.example.net/x Runtime.getRuntime().exec')) },
    { name: 'classes2.dex', data: concat(utf16le('secondary dex data')) },
    { name: 'META-INF/CERT.RSA', data: new Uint8Array([9, 9, 9, 9]) },
    { name: 'lib/arm64-v8a/liby.so', data: new Uint8Array([0x7f]) }
  ]);
  const parts = await extractApkParts(new Blob([apk]));
  assert.ok(parts, 'extracted');
  const zip = await parseZip(apk);
  assert.equal(parts.entries.length, zip.entries.length);
  assert.deepEqual([...parts.manifest], [...zip.manifest]);
  assert.equal(parts.dex.length, 2);
  assert.ok(parts.dex[0].data.length > 0);
  assert.equal(parts.certs.length, 1);
  assert.equal(parts.sha256, await sha256Hex(apk));
  assert.equal(parts.hasLib, true);
  // والاستخراج → scanApkParts يدي نفس نتيجة الفحص الكامل
  const verdict = await scanApkParts({ ...parts, entryCount: parts.entries.length }, 'y.apk');
  const full = await scanFile(apk, 'y.apk');
  assert.equal(verdict.verdict, full.verdict);
});
