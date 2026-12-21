// باحث الشيلد: بيدوّر على الثغرات والفيروسات والهجمات الجديدة (والقديمة) ويترجمها لقواعد كشف وحماية.
// طبقتين: مصادر موثوقة مباشرة (CISA/URLhaus/OpenPhish/NVD) + بحث الويب بالعقل (Gemini search) للعمق.
// التعلم: كل تهديد جديد → قاعدة كشف تدخل في محرّك الفحص + قاعدة معرفة تعرض في الصفحة.
import { callGemini, extractAnswer } from '../gemini.js';
import { saveThreats, addRules, saveResearchReport, getThreats, getRules } from './store.js';
import { selfAudit } from './guardian.js';
import { sendMail } from '../mailer.js';

// ملاحظة أمانة: الاختيارات تتولد وقت الاستدعاء بس — أي timer أو side-effect على مستوى
// الموديول بيأخر idle الـisolate وبيوقع بناء Workers Builds (health-check بعد النشر).
const fetchOpts = () => ({ signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'DoozShield-Researcher/1.0' } });

function parseJsonSafe(text) {
  const m = String(text || '').match(/[\[{][\s\S]*[\]}]/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch (_) { return null; }
}

// ── محللات المصادر (دالة خالصة لكل مصدر — قابلة للاختبار ببيانات جاهزة) ──
// ملاحظة مهمة: مصادر التغذيات الكبيرة (CISA/URLhaus) بتتقرا نص وتتمسح بـregex خطي —
// من غير JSON.parse للملف كامل، لأن حد CPU على الخطة المجانية (10ms لكل تشغيل cron) بيتنفذ.

// CISA KEV: الثغرات المستغلّة فعليًا في الهجمات (الأهم دائمًا)
export function parseKevText(text, sinceMs) {
  const out = [];
  const re = /\{[^{}]*?"cveID"\s*:\s*"(CVE-[^"]+)"[^{}]*?"vendorProject"\s*:\s*"([^"]*)"[^{}]*?"product"\s*:\s*"([^"]*)"[^{}]*?"dateAdded"\s*:\s*"([\d-]+)"[^{}]*?"shortDescription"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  for (const m of String(text || '').matchAll(re)) {
    const added = Date.parse(m[4]) || 0;
    if (sinceMs && added < sinceMs) continue;
    out.push({
      title: m[1] + ': ' + m[2] + ' ' + m[3],
      type: 'vulnerability',
      severity: 'critical',
      what: m[5].slice(0, 500),
      defense: 'حدّث ' + m[2] + ' ' + m[3] + ' فورًا — الثغرة دي مستغلّة فعليًا في هجمات حقيقية.',
      source: 'CISA KEV'
    });
    if (out.length >= 25) break;
  }
  return out;
}

// URLhaus: روابط فيها برمجيات خبيثة حديثة → أنماط الدومينات + الكلمات
export function parseUrlhausText(text) {
  const threats = [];
  const rules = [];
  const tldCount = {};
  const re = /\{[^{}]*?"url"\s*:\s*"((?:[^"\\]|\\.)+)"[^{}]*?"threat"\s*:\s*"([^"]*)"/g;
  let n = 0;
  for (const m of String(text || '').matchAll(re)) {
    if (n++ >= 400) break;
    const url = m[1].replace(/\\\//g, '/');
    const threat = m[2].trim();
    const host = (() => { try { return new URL(url).hostname.toLowerCase(); } catch (_) { return ''; } })();
    if (!host) continue;
    const tld = host.split('.').pop();
    if (tld && tld.length <= 6) tldCount[tld] = (tldCount[tld] || 0) + 1;
    if (threat) {
      threats.push({ title: 'Malware URL (' + threat + ')', type: 'malware', severity: 'high', what: 'رابط نُشر حديثًا لتوزيع برمجيات خبيثة (' + threat + ').', defense: 'احجب الروابط المشابهة وانتبه للرسائل اللي بتوصلك بالروابط دي.', source: 'URLhaus' });
    }
    if (threats.length >= 20) break;
  }
  // أكتر الامتدادات تكرارًا في توزيع البرمجيات الخبيثة
  for (const [tld, n2] of Object.entries(tldCount).sort((a, b) => b[1] - a[1]).slice(0, 6)) {
    if (n2 >= 8) rules.push({ kind: 'tld', value: tld, note: 'URLhaus malware distribution', severity: 'high', source: 'URLhaus' });
  }
  return { threats, rules };
}

// OpenPhish: روابط تصيّد جديدة → كلمات مفتاحية + دومينات
export function parseOpenPhish(text) {
  const threats = [];
  const rules = [];
  const lines = String(text || '').split('\n').filter((l) => /^https?:\/\//i.test(l.trim())).slice(0, 300);
  const words = {};
  for (const line of lines) {
    const url = line.trim();
    const host = (() => { try { return new URL(url).hostname.toLowerCase(); } catch (_) { return ''; } })();
    if (!host) continue;
    for (const w of ['login', 'verify', 'update', 'secure', 'account', 'wallet', 'bonus', 'prize', 'otp', 'confirm']) {
      if (url.toLowerCase().includes(w)) words[w] = (words[w] || 0) + 1;
    }
    if (host.split('.').length >= 4 && !/\.(com|org|net|edu|gov)$/.test(host)) {
      rules.push({ kind: 'host', value: host.split('.').slice(-2).join('.'), note: 'OpenPhish phishing host', severity: 'high', source: 'OpenPhish' });
    }
  }
  threats.push({ title: 'Phishing wave detected (' + lines.length + ' URLs)', type: 'phishing', severity: 'high', what: 'موجة تصيّد جديدة اترصدت (' + lines.length + ' رابط) — بيشكّل حملات نصب وسرقة بيانات.', defense: 'ما تدخلش بيانات في روابط غير رسمية، وتأكد من الدومين حرف بحرف.', source: 'OpenPhish' });
  for (const [w, n] of Object.entries(words).sort((a, b) => b[1] - a[1]).slice(0, 8)) {
    if (n >= 5) rules.push({ kind: 'keyword', value: w, note: 'OpenPhish lure word', severity: 'medium', source: 'OpenPhish' });
  }
  return { threats, rules: rules.slice(0, 25) };
}

// NVD: أحدث ثغرات أندرويد/الويب
export function parseNvd(json, max = 12) {
  const out = [];
  for (const item of ((json && json.vulnerabilities) || []).slice(0, max)) {
    const c = item.cve;
    if (!c) continue;
    out.push({
      title: (c.id || 'CVE') + ': ' + String((c.descriptions || []).find((d) => d.lang === 'en')?.value || '').slice(0, 120),
      type: 'vulnerability',
      severity: /CRITICAL|HIGH/i.test(String((c.metrics?.cvssMetricV31 || [])[0]?.cvssData?.baseSeverity || '')) ? 'high' : 'medium',
      what: String((c.descriptions || []).find((d) => d.lang === 'en')?.value || '').slice(0, 500),
      defense: 'راجع التحديث الأمني للمنتج المصاب وطبّقه.',
      source: 'NVD'
    });
  }
  return out;
}

// التعلم: تهديدات → قواعد كشف (للـurl scanner وfile scanner) — الكلمات المعنوية بس
export function distillRules(threats) {
  const rules = [];
  const STOP = new Set(['with', 'from', 'that', 'this', 'have', 'been', 'will', 'your', 'about', 'into', 'over', 'they', 'them', 'لذلك', 'التي', 'الذي', 'على', 'من', 'في', 'إلى', 'الى']);
  for (const t of threats) {
    if (t.type === 'phishing' || t.type === 'scam') {
      const words = String(t.title).toLowerCase().match(/[a-z\u0600-\u06FF]{5,18}/g) || [];
      for (const w of [...new Set(words)].filter((w) => !STOP.has(w)).slice(0, 2)) {
        rules.push({ kind: 'keyword', value: w, note: t.title, severity: 'medium', source: t.source });
      }
    }
    // الثغرات معرفة (threats) — مش قواعد كشف نمطية
  }
  return rules.slice(0, 20);
}

// بحث الويب بالعقل (نفس نمط الباحث الأسبوعي) — عمق + لغة الطبيعة
async function aiResearch(KEY, env) {
  const today = new Date().toISOString().slice(0, 10);
  const r = await callGemini(KEY, {
    contents: [{
      role: 'user',
      parts: [{
        text: 'Today is ' + today + '. Search the web for NEW security threats from the last 7 days: actively exploited vulnerabilities (CVE/KEV), new Android malware campaigns, new phishing/scam waves (especially Arabic/English targeting phone users), and attacks against websites/Cloudflare Workers.\n' +
          'Return ONLY a JSON array (max 8 items) of {"title","type":"phishing|malware|vulnerability|scam","severity":"low|medium|high|critical","what":"max 2 sentences","defense":"one concrete defense step","source":"source name"}.\n' +
          'Include only threats confirmed in reliable sources. If none found, return [].'
      }]
    }]
  }, Date.now(), {
    models: ['gemini-3.5-flash-lite'], timeoutMs: 30000, maxTokens: 1800, temperature: 0.1,
    search: true, fc: { env, queries: ['new android malware campaign ' + today, 'actively exploited vulnerability this week ' + today, 'new phishing wave ' + today] }
  });
  const arr = parseJsonSafe(r.ok ? extractAnswer(r.json) : '');
  return Array.isArray(arr) ? arr.filter((t) => t && t.title && t.type).slice(0, 8) : [];
}

// ── ترجمة التهديدات (عربي/إنجليزي) — المحتوى يبان بلغة الجهاز زي الموقع والأبلكيشن ──
// دالة خالصة قابلة للاختبار: بتمزج الترجمات في العناصر بالترتيب/الرقم i.
export function mergeTranslations(items, translations) {
  for (const tr of translations || []) {
    const it = items[Number(tr && tr.i)];
    if (!it) continue;
    for (const f of ['title_ar', 'title_en', 'what_ar', 'what_en', 'defense_ar', 'defense_en']) {
      if (typeof tr[f] === 'string' && tr[f].trim()) it[f] = tr[f].trim().slice(0, 600);
    }
  }
  return items;
}

async function translateThreats(env, items) {
  if (!env.GEMINI_API_KEY || !items.length) return 0;
  let done = 0;
  for (let start = 0; start < items.length && start < 24; start += 12) {
    const chunk = items.slice(start, start + 12);
    const payload = chunk.map((t, j) => ({
      i: start + j,
      title: String(t.title || '').slice(0, 160),
      what: String(t.what || '').slice(0, 500),
      defense: String(t.defense || '').slice(0, 300)
    }));
    try {
      const r = await callGemini(env.GEMINI_API_KEY, {
        contents: [{
          role: 'user',
          parts: [{
            text: 'These are security-threat entries. Translate/normalize each into BOTH Arabic and English.\n' +
              'Return ONLY a JSON array with one object per input, keeping the same "i" values: ' +
              '{"i":0,"title_ar":"...","title_en":"...","what_ar":"...","what_en":"...","defense_ar":"...","defense_en":"..."}\n' +
              'Rules: keep CVE IDs and product names untranslated inside Arabic text; if a field is already in that language, keep its meaning and polish it; titles ≤ 120 chars, what ≤ 450 chars, defense ≤ 220 chars.\n' +
              'Input: ' + JSON.stringify(payload)
          }]
        }]
      }, Date.now(), { models: ['gemini-3.5-flash-lite'], timeoutMs: 30000, maxTokens: 4000, temperature: 0.1 });
      const arr = parseJsonSafe(r.ok ? extractAnswer(r.json) : '');
      if (Array.isArray(arr)) {
        mergeTranslations(items, arr);
        done += arr.length;
      }
    } catch (_) { /* الترجمة اختيارية — العناصر بتفضل بأصل لغتها بصراحة */ }
  }
  return done;
}

// ── التشغيل اليومي ──
export async function shieldDailyResearch(env) {
  const report = { ok: true, at: Date.now(), sources: {}, threatsAdded: 0, rulesAdded: 0, errors: [] };
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const allThreats = [];
  const allRules = [];

  const grab = async (name, fn) => {
    try {
      const r = await fn();
      report.sources[name] = r && r.count != null ? r.count : (Array.isArray(r) ? r.length : 0);
      return r;
    } catch (e) {
      report.errors.push(name + ': ' + String(e && e.message).slice(0, 80));
      report.sources[name] = 'error';
      return null;
    }
  };

  // المصادر المباشرة (قراءة نصية محدودة — رخيصة على حدود CPU)
  await grab('cisa_kev', async () => {
    const res = await fetch('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', fetchOpts());
    const text = (await res.text().catch(() => '')).slice(0, 3 * 1024 * 1024);
    const items = parseKevText(text, weekAgo);
    items.forEach((t) => allThreats.push(t));
    return { count: items.length };
  });

  await grab('urlhaus', async () => {
    const res = await fetch('https://urlhaus-api.abuse.ch/v1/urls/recent/', fetchOpts());
    const text = (await res.text().catch(() => '')).slice(0, 1536 * 1024);
    const r = parseUrlhausText(text);
    r.threats.forEach((t) => allThreats.push(t));
    r.rules.forEach((x) => allRules.push(x));
    return { count: r.threats.length };
  });

  await grab('openphish', async () => {
    const res = await fetch('https://openphish.com/feed.txt', fetchOpts());
    const r = parseOpenPhish(await res.text().catch(() => ''));
    r.threats.forEach((t) => allThreats.push(t));
    r.rules.forEach((x) => allRules.push(x));
    return { count: r.threats.length };
  });

  await grab('nvd', async () => {
    const d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().replace(/\.\d+Z$/, '.000Z');
    const res = await fetch('https://services.nvd.nist.gov/rest/json/cves/2.0?pubStartDate=' + encodeURIComponent(d) + '&keywordSearch=android&resultsPerPage=12', fetchOpts());
    const items = parseNvd(await res.json().catch(() => null));
    items.forEach((t) => allThreats.push(t));
    return { count: items.length };
  });

  // البحث العميق بالعقل
  if (env.GEMINI_API_KEY) {
    await grab('ai_research', async () => {
      const items = await aiResearch(env.GEMINI_API_KEY, env);
      items.forEach((t) => allThreats.push(t));
      return { count: items.length };
    });
  } else {
    report.sources.ai_research = 'skipped (no key)';
  }

  // الترجمة: كل التهديدات الجديدة + أقدم غير المترجمة (حد 12 قديم لكل دورة — التحديث تدريجي أمين)
  try {
    const old = (await getThreats(env).catch(() => [])).filter((t) => !t.title_ar).slice(0, 12);
    const pool = allThreats.concat(old);
    if (env.GEMINI_API_KEY && pool.length) {
      report.translated = await translateThreats(env, pool);
    }
    // التعلم: حفظ التهديدات + قواعد الكشف الجديدة
    await saveThreats(env, pool);
    report.threatsNew = allThreats.length;
    const ar = await addRules(env, allRules.concat(distillRules(allThreats)));
    report.rulesAdded = ar.added;
    report.rulesTotal = ar.total;
  } catch (e) {
    report.errors.push('store: ' + String(e && e.message).slice(0, 80));
  }

  // التدقيق الذادي
  try {
    report.audit = await selfAudit(env);
  } catch (e) {
    report.errors.push('audit: ' + String(e && e.message).slice(0, 80));
  }

  report.ok = report.errors.length === 0;
  await saveResearchReport(env, report);
  return report;
}

// الملخص الأسبوعي بالبريد (تقرير الحماية — التحديث الدوري)
export async function shieldWeeklyDigest(env) {
  try {
    const threats = await getThreats(env);
    const rules = await getRules(env);
    const recent = threats.slice(0, 10);
    const body = [
      'تقرير الحماية الأسبوعي — Dooz Shield',
      '',
      'التهديدات في القاعدة: ' + threats.length,
      'قواعد الكشف النشطة: ' + rules.length,
      '',
      'أحدث التهديدات:',
      ...(recent.length ? recent.map((t) => '- [' + t.severity + '] ' + t.title + ' (' + t.source + ')') : ['- مفيش تهديدات مسجلة']),
      '',
      'التدقيق الذادي: ' + (threats.length ? 'شغال — راجع /shield للتفاصيل' : 'شغال')
    ].join('\n');
    await sendMail(env, '🛡️ تقرير الحماية الأسبوعي — Dooz Shield', body);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message).slice(0, 120) };
  }
}
