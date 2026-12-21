// فحص الملفات (APK/ZIP/DEX/أي ملف): بصمة SHA-256 + تحليل الهيكل + الصلاحيات + سلاسل DEX المشبوهة.
// منهجية معزولة زي Dooz-Shield: تحليل ساكن فقط — ما بيشغّلش أي حاجة من الملف أبدًا.
import { buildVerdict } from './verdict.js';

const MAX_FILE = 5 * 1024 * 1024; // 5MB حد أقصى (تحت سقف الجسم 8MB)

// صلاحيات عالية الخطورة في أندرويد (مؤشّر قوي على نية خبيثة أو خطر)
const HIGH_PERMS = {
  SEND_SMS: 'إرسال رسائل SMS',
  READ_SMS: 'قراءة رسائل SMS',
  RECEIVE_SMS: 'استقبال رسائل SMS (سرقة OTP)',
  RECEIVE_MMS: 'استقبال MMS',
  READ_CALL_LOG: 'قراءة سجل المكالمات',
  WRITE_CALL_LOG: 'تعديل سجل المكالمات',
  PROCESS_OUTGOING_CALLS: 'اعتراض المكالمات الصادرة',
  BIND_ACCESSIBILITY_SERVICE: 'خدمة إمكانية الوصول (تحكّم كامل بالشاشة)',
  BIND_DEVICE_ADMIN: 'مدير الجهاز',
  SYSTEM_ALERT_WINDOW: 'نوافذ منبثقة فوق التطبيقات',
  REQUEST_INSTALL_PACKAGES: 'تثبيت تطبيقات أخرى',
  MANAGE_EXTERNAL_STORAGE: 'تحكم كامل في التخزين',
  READ_CONTACTS: 'قراءة جهات الاتصال',
  WRITE_CONTACTS: 'تعديل جهات الاتصال',
  RECORD_AUDIO: 'تسجيل الصوت',
  READ_PHONE_STATE: 'قراءة حالة الهاتف (IMEI)',
  ANSWER_PHONE_CALLS: 'الرد على المكالمات'
};
const MED_PERMS = {
  INTERNET: 'الإنترنت',
  RECEIVE_BOOT_COMPLETED: 'التشغيل عند الإقلاع',
  WAKE_LOCK: 'إبقاء الجهاز مستيقظًا',
  FOREGROUND_SERVICE: 'خدمة أمامية دائمة',
  WRITE_SETTINGS: 'تعديل إعدادات النظام',
  READ_EXTERNAL_STORAGE: 'قراءة التخزين',
  REQUEST_IGNORE_BATTERY_OPTIMIZATIONS: 'تجاوز توفير البطارية',
  QUERY_ALL_PACKAGES: 'الاستعلام عن كل التطبيقات المثبتة'
};

const DEX_DANGER = [
  { re: /\/system\/bin\/su|\/system\/xbin\/su|Superuser\.apk|magisk|kernelsu/gi, key: 'root-tool', weight: 12, ar: 'أدوات صلاحيات الجذر (root) داخل التشفير', en: 'Root-tool strings inside the binary', attack: 'riskware' },
  { re: /Runtime\.getRuntime\(\)\.exec|pm install|am start|sms send/gi, key: 'shell-exec', weight: 20, ar: 'أوامر تشغيل نظام / تثبيت / إرسال SMS', en: 'System-exec / install / SMS-send commands', attack: 'trojan' },
  { re: /frida|xposed|substrate|cydia/gi, key: 'hook-tool', weight: 8, ar: 'أدوات تعديل/حقن معروفة', en: 'Known hooking/tampering tools', attack: 'riskware' },
  { re: /https?:\/\/(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?/g, key: 'raw-ip-url', weight: 12, ar: 'روابط بأرقام IP مباشرة (قيادة تحكم محتملة)', en: 'Raw-IP URLs (possible command & control)', attack: 'trojan' },
  { re: /airpush|leadbolt|applovin|startapp|inmobi/gi, key: 'ad-sdk', weight: 8, ar: 'شبكات إعلانات متطفلة معروفة', en: 'Known aggressive ad networks', attack: 'adware' },
  { re: /accessibility_service|performGlobalAction|dispatchGesture/gi, key: 'a11y-abuse', weight: 15, ar: 'استخدام خدمة إمكانية الوصول للتحكم بالشاشة', en: 'Accessibility-service screen control', attack: 'spyware' },
  { re: /getDeviceId|getImei|getSubscriberId|getLine1Number/gi, key: 'id-harvest', weight: 10, ar: 'جمع معرّفات الجهاز (IMEI/رقم الهاتف)', en: 'Device-ID harvesting (IMEI/phone number)', attack: 'spyware' }
];

export async function sha256Hex(bytes) {
  const d = await crypto.subtle.digest('SHA-256', bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function u16(b, o) { return b[o] | (b[o + 1] << 8); }
function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// قارئ ZIP مبسّط (Central Directory) — كافٍ وآمن لاستخراج الأسماء وملفات محددة
export async function parseZip(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const out = { isZip: false, entries: [], manifest: null, dex: [], certs: [], hasLib: false };
  // EOCD: آخر 65KB
  const start = Math.max(0, b.length - 65557);
  let eocd = -1;
  for (let i = b.length - 22; i >= start; i--) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) { eocd = i; break; }
  }
  if (eocd < 0) return out;
  out.isZip = true;
  const count = u16(b, eocd + 10);
  let off = u32(b, eocd + 16);
  for (let n = 0; n < count && off + 46 <= b.length; n++) {
    if (u32(b, off) !== 0x02014b50) break;
    const method = u16(b, off + 10);
    const compSize = u32(b, off + 20);
    const uncompSize = u32(b, off + 24);
    const nameLen = u16(b, off + 28);
    const extraLen = u16(b, off + 30);
    const cmtLen = u16(b, off + 32);
    const localOff = u32(b, off + 42);
    const name = new TextDecoder('utf-8').decode(b.subarray(off + 46, off + 46 + nameLen));
    out.entries.push({ name, size: uncompSize, compressed: compSize, method });

    const extract = async () => {
      if (localOff + 30 > b.length) return null;
      if (u32(b, localOff) !== 0x04034b50) return null;
      const ln = u16(b, localOff + 26);
      const le = u16(b, localOff + 28);
      const dataStart = localOff + 30 + ln + le;
      const raw = b.subarray(dataStart, dataStart + compSize);
      if (method === 0) return raw;
      if (method === 8) {
        try { return await inflateRaw(raw); } catch (_) { return null; }
      }
      return null;
    };

    if (name === 'AndroidManifest.xml') out.manifest = await extract();
    else if (/^classes\d*\.dex$/.test(name)) out.dex.push({ name, data: await extract() });
    else if (/^META-INF\/.+\.(RSA|DSA|EC)$/i.test(name)) out.certs.push({ name, data: await extract() });
    else if (/^lib\/.+\.so$/i.test(name)) out.hasLib = true;

    off += 46 + nameLen + extraLen + cmtLen;
  }
  return out;
}

// استخراج الصلاحيات: نصوص الـAXML المخزنة UTF-16LE — بندوّر على android.permission.* بدون تفسير كامل
export function extractPermissionStrings(data) {
  if (!data || !data.length) return [];
  const found = new Set();
  // UTF-16LE scan: نصوص الـAXML المخزنة ويداتين لكل حرف
  const u16str = [];
  for (let i = 0; i + 1 < data.length; i += 2) {
    const c = data[i] | (data[i + 1] << 8);
    u16str.push(c >= 0x20 && c < 0x7f ? String.fromCharCode(c) : '\u0000');
  }
  const textU16 = u16str.join('');
  const re = /[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+\.permission\.[A-Z_0-9]+|android\.permission\.[A-Z_0-9]+/g;
  for (const m of textU16.matchAll(re)) found.add(m[0].toUpperCase());
  // UTF-8/latin1 scan (بعض الأدوات بتخزن utf-8)
  const textU8 = new TextDecoder('latin1').decode(data);
  for (const m of textU8.matchAll(re)) found.add(m[0].toUpperCase());
  return [...found];
}

export function dexStrings(data) {
  if (!data || !data.length) return { urls: [], danger: [] };
  const text = new TextDecoder('latin1').decode(data.subarray(0, Math.min(data.length, 3 * 1024 * 1024)));
  const urls = [...new Set([...text.matchAll(/https?:\/\/[^\s"'<>\\]{4,120}/g)].map((m) => m[0]))].slice(0, 40);
  const danger = [];
  for (const rule of DEX_DANGER) {
    const hits = text.match(rule.re);
    if (hits && hits.length) danger.push({ ...rule, count: hits.length, sample: String(hits[0]).slice(0, 60) });
  }
  return { urls, danger };
}

function permFindings(perms) {
  const findings = [];
  const attackTypes = new Set();
  const high = perms.filter((p) => HIGH_PERMS[p.split('.').pop()]);
  const med = perms.filter((p) => MED_PERMS[p.split('.').pop()]);
  if (high.length) {
    findings.push({
      key: 'high-perms', weight: Math.min(45, high.length * 15), detail: high.slice(0, 8).join(', '),
      ar: 'صلاحيات عالية الخطورة: ' + high.slice(0, 4).map((p) => HIGH_PERMS[p.split('.').pop()] || p).join('، '),
      en: 'High-risk permissions: ' + high.slice(0, 4).map((p) => p.split('.').pop()).join(', ')
    });
    if (high.some((p) => /SMS/.test(p))) attackTypes.add('trojan');
    if (high.some((p) => /ACCESSIBILITY|CALL_LOG|CONTACTS|PHONE_STATE/.test(p))) attackTypes.add('spyware');
    if (!attackTypes.size) attackTypes.add('riskware');
  }
  if (med.length) {
    findings.push({
      key: 'med-perms', weight: Math.min(12, med.length * 3), detail: med.slice(0, 8).join(', '),
      ar: 'صلاحيات متوسطة الخطورة (' + med.length + '): ' + med.slice(0, 3).map((p) => MED_PERMS[p.split('.').pop()] || p).join('، '),
      en: 'Medium-risk permissions (' + med.length + '): ' + med.slice(0, 3).map((p) => p.split('.').pop()).join(', ')
    });
    if (!attackTypes.size && med.length >= 6) attackTypes.add('riskware');
  }
  return { findings, attackTypes: [...attackTypes] };
}

// القواعد الخارجية (من الباحث): perm / string
function rulesFindings(rules, perms, dexText) {
  const findings = [];
  const attackTypes = new Set();
  for (const r of rules || []) {
    if (r.kind === 'perm' && perms.some((p) => p.endsWith(String(r.value).toUpperCase()))) {
      findings.push({ key: 'rule-perm', weight: 12, detail: r.value, ar: 'صلاحية مُضاف حديثًا لقاعدة التهديدات (' + (r.note || 'باحث الشيلد') + ')', en: 'Permission recently added to the threat database (' + (r.note || 'shield researcher') + ')' });
      attackTypes.add('riskware');
    } else if (r.kind === 'string' && dexText && dexText.includes(String(r.value))) {
      findings.push({ key: 'rule-string', weight: 25, detail: r.value, ar: 'نمط برمجي خبيث مُضاف حديثًا لقاعدة التهديدات', en: 'Malware pattern recently added to the threat database' });
      attackTypes.add('malware');
    }
  }
  return { findings, attackTypes: [...attackTypes] };
}

// ── النواة المشتركة لتحليل APK (تتستخدم من الفحص الكامل ومن فحص الأجزاء المستخرجة) ──
async function apkVerdict({ name, size, sha, perms, dexInfo, certs, hasLib, entryCount, rules, sampled }) {
  const findings = [];
  const attackTypes = new Set();
  const add = (key, weight, detail, ar, en) => findings.push({ key, weight, detail, ar, en });

  const pf = permFindings(perms);
  findings.push(...pf.findings);
  pf.attackTypes.forEach((t) => attackTypes.add(t));

  if (!certs.length) {
    add('unsigned', 10, 'no META-INF signature', 'التطبيق من غير توقيع ظاهر (أقل موثوقية)', 'App has no visible signature (less trustworthy)');
  } else {
    for (const c of certs.slice(0, 2)) {
      const fp = await sha256Hex(c.data);
      add('signature', 0, c.name + ' sha256:' + fp.slice(0, 16), 'بصمة توقيع التطبيق: ' + fp.slice(0, 24), 'Signing-certificate fingerprint: ' + fp.slice(0, 24));
    }
  }
  for (const dg of dexInfo.danger) {
    add(dg.key, dg.weight, (dg.count || 1) + ' hits', dg.ar, dg.en);
    attackTypes.add(dg.attack);
  }
  // سلوك سلسلة خبيثة: صلاحيات SMS + أوامر تنفيذ نظام = تروجان مؤكد
  const sms = perms.some((p) => /\.SEND_SMS$|\.READ_SMS$|\.RECEIVE_SMS$/.test(p));
  const exec = dexInfo.danger.some((d) => d.key === 'shell-exec');
  if (sms && exec) {
    add('behavior-chain', 18, 'SMS perms + exec commands', 'سلسلة سلوك خبيثة: صلاحيات رسائل + أوامر تنفيذ (تروجان)', 'Malicious behavior chain: SMS permissions + exec commands (trojan)');
    attackTypes.add('trojan');
  }

  const rf = rulesFindings(rules, perms, dexInfo.sampleText || '');
  findings.push(...rf.findings);
  rf.attackTypes.forEach((t) => attackTypes.add(t));

  if (sampled) {
    add('sampled-scan', 0, 'client-extracted parts', 'التحليل: الهيكل الكامل + الصلاحيات + عيّنات الكود — الملف نفسه ما اتبعتش كامل وما بيتخزنش', 'Analysis: full structure + permissions + code samples — the full file is never uploaded or stored');
  }

  return buildVerdict({
    subject: String(name || 'file').slice(0, 200),
    kind: 'file',
    findings,
    attackTypes: [...attackTypes],
    meta: {
      sha256: sha || 'غير متاح',
      sha256_source: sha ? (sampled ? 'client-local' : 'server') : 'unavailable',
      size: size || 0,
      apk: true,
      entries: entryCount,
      sampled: !!sampled,
      permissions: perms.slice(0, 30),
      urls: dexInfo.urls.slice(0, 10)
    }
  });
}

export async function scanFile(bytes, name, { rules = [] } = {}) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length > MAX_FILE) {
    return buildVerdict({
      subject: String(name || 'file'), kind: 'file',
      findings: [{ key: 'too-big', weight: 0, detail: b.length + ' bytes', ar: 'الملف أكبر من الحد (5MB) — ابعته مضغوط أو رابطه', en: 'File exceeds the 5MB limit — send it compressed or as a link' }],
      attackTypes: []
    });
  }

  const findings = [];
  const attackTypes = new Set();
  const add = (key, weight, detail, ar, en) => findings.push({ key, weight, detail, ar, en });
  const sha = await sha256Hex(b);

  const isZipMagic = b[0] === 0x50 && b[1] === 0x4b;
  const isDexMagic = b[0] === 0x64 && b[1] === 0x65 && b[2] === 0x78;
  const isElf = b[0] === 0x7f && b[1] === 0x45 && b[2] === 0x4c && b[3] === 0x46;
  const isPdf = b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;

  if (isZipMagic) {
    const zip = await parseZip(b);
    const isApk = !!(zip.manifest && zip.dex.length);
    if (isApk) {
      const perms = extractPermissionStrings(zip.manifest);
      const dexInfo = { urls: [], danger: [], sampleText: '' };
      for (const d of zip.dex.slice(0, 3)) {
        const info = dexStrings(d.data);
        dexInfo.urls.push(...info.urls);
        dexInfo.danger.push(...info.danger);
      }
      dexInfo.sampleText = new TextDecoder('latin1').decode(b.subarray(0, Math.min(b.length, 512 * 1024)));
      return apkVerdict({ name, size: b.length, sha, perms, dexInfo, certs: zip.certs, hasLib: zip.hasLib, entryCount: zip.entries.length, rules, sampled: false });
    }
    if (zip.entries.length) {
      add('zip-plain', 4, zip.entries.length + ' entries', 'ملف ZIP عادي (' + zip.entries.length + ' عنصر)', 'Plain ZIP archive (' + zip.entries.length + ' entries)');
    }
  } else if (isDexMagic) {
    const dexInfo = dexStrings(b);
    add('standalone-dex', 25, 'DEX file', 'ملف DEX مستقل (كود تنفيذي من مصدر غير معروف)', 'Standalone DEX file (executable code from unknown source)');
    attackTypes.add('riskware');
    for (const dg of dexInfo.danger) {
      add(dg.key, dg.weight, (dg.count || 1) + ' hits', dg.ar, dg.en);
      attackTypes.add(dg.attack);
    }
    const rf = rulesFindings(rules, [], new TextDecoder('latin1').decode(b.subarray(0, Math.min(b.length, 512 * 1024))));
    findings.push(...rf.findings);
    rf.attackTypes.forEach((t) => attackTypes.add(t));
    return buildVerdict({
      subject: String(name || 'file').slice(0, 200), kind: 'file', findings, attackTypes: [...attackTypes],
      meta: { sha256: sha, sha256_source: 'server', size: b.length, apk: false, entries: 0, permissions: [], urls: dexInfo.urls.slice(0, 10) }
    });
  } else if (isElf) {
    add('native-binary', 15, 'ELF binary', 'ملف تنفيذي أصلي (من غير مصدر رسمي ما يتثبتش)', 'Native executable (do not run outside official sources)');
    attackTypes.add('riskware');
  } else if (isPdf) {
    add('pdf', 2, 'PDF', 'ملف PDF — انتبه لمحتوى الروابط جواه', 'PDF file — beware of links inside it');
  } else {
    add('unknown-type', 3, String(name || '').slice(0, 60), 'نوع ملف غير معروف — اتأكد من المصدر', 'Unknown file type — verify the source');
  }

  const rf = rulesFindings(rules, [], new TextDecoder('latin1').decode(b.subarray(0, Math.min(b.length, 512 * 1024))));
  findings.push(...rf.findings);
  rf.attackTypes.forEach((t) => attackTypes.add(t));

  return buildVerdict({
    subject: String(name || 'file').slice(0, 200),
    kind: 'file',
    findings,
    attackTypes: [...attackTypes],
    meta: {
      sha256: sha, sha256_source: 'server', size: b.length,
      apk: false, entries: 0, sampled: false,
      permissions: [], urls: []
    }
  });
}

// ── فحص الأجزاء المستخرجة محليًا (لملفات APK الكبيرة بأي حجم) ──
// العميل بيقري الملف على جهازه (بلا كود تحميل كامل) ويبعت بس: قائمة العناصر +
// الـManifest مفكوك + عيّنات من الـDEX + الشهادات + بصمة SHA-256 المحسوبة محليًا.
// الحدود ما اتغيرتش: الجسم JSON لسه ≤8MB والحد المعتاد للفحص ما اتلمستش.
export async function scanApkParts(parts, name, { rules = [] } = {}) {
  const p = parts || {};
  const perms = extractPermissionStrings(p.manifest);
  const dexInfo = { urls: [], danger: [], sampleText: '' };
  for (const d of (p.dex || []).slice(0, 3)) {
    const info = dexStrings(d.data);
    dexInfo.urls.push(...info.urls);
    dexInfo.danger.push(...info.danger);
    if (!dexInfo.sampleText) dexInfo.sampleText = new TextDecoder('latin1').decode((d.data || new Uint8Array(0)).subarray(0, 512 * 1024));
  }
  return apkVerdict({
    name,
    size: Number(p.size) || 0,
    sha: /^[a-f0-9]{64}$/i.test(String(p.sha256 || '')) ? String(p.sha256) : '',
    perms,
    dexInfo,
    certs: p.certs || [],
    hasLib: !!p.hasLib,
    entryCount: Number(p.entryCount != null ? p.entryCount : (p.entries || []).length) || 0,
    rules,
    sampled: true
  });
}

export { MAX_FILE, HIGH_PERMS, MED_PERMS };
