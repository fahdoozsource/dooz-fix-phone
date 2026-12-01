import { getPhoneInfo } from './netlify/functions/phone-data/index.js';
import { weeklyUpdate, handleModels } from './src/weekly.js';
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
const FAST_MODELS = ['gemini-3.5-flash-lite'];
const MAX_USER_MESSAGES = 6;
const MAX_IMAGES_PER_SESSION = 5;
const MAX_TEXT_LENGTH = 2000;
const TOTAL_BUDGET_MS = 40000;
const MAIN_TIMEOUT_MS = 20000;
const KV_TTL = 60 * 60 * 24 * 365 * 2;

const WELCOME =
  'وعليكم السلام ورحمة الله وبركاته، أهلًا بك في موقع ورشة دوز فيكس فون للاستشارة في مشاكل وأعطال الهواتف.';
const THANKS_REPLY = 'الشكر لله، تحت أمرك.';
const FAREWELL = 'السلام عليكم ورحمة الله وبركاته.';
const PRICE_TITLE = 'التكلفة التقريبية:';
const PRICE_NOTE = 'الأسعار بتتغير من محل لمحل وعلى حسب السوق.';
const PRICE_FAIL_NOTE = 'معرفتش أوصل لسعر مناسب دلوقتي، اسأل فني صيانة قريب منك عن السعر.';

// رسائل الأخطاء الواضحة (البند 16)
const ERR_MSG = {
  timeout: 'الرد اتأخر أكتر من المعتاد.',
  busy: 'الخدمة مشغولة دلوقتي بسبب كتر الطلبات.',
  config: 'في مشكلة في إعدادات الموقع، بلّغ إدارة الموقع.',
  upstream: 'حصلت مشكلة مؤقتة في خدمة التشخيص.',
  network: 'تعذر الاتصال بخدمة التشخيص دلوقتي.',
  unknown: 'حصلت مشكلة غير متوقعة.'
};

function errOut(code) {
  const c = ERR_MSG[code] ? code : 'unknown';
  return { error: ERR_MSG[c], code: c, retry: true };
}

function codeForStatus(status, msg) {
  if (status === 429) return 'busy';
  if (status === 401 || status === 403 || (status === 400 && /api key/i.test(msg || ''))) return 'config';
  return 'upstream';
}

const LATIN_OK = new Set([
  'ios', 'usb', 'sim', 'lcd', 'led', 'ic', 'dfu', 'frp', 'nfc', 'gps', 'otg',
  'sd', 'gb', 'tb', 'mah', 'ram', 'rom', 'cpu', 'gpu', 'pin', 'ssd', 'pc',
  'tv', 'id', 'vpn', 'apn', 'ime', 'imei', 'oled', 'wifi', 'wi-fi', 'type-c',
  'ui', 'one', 'miui', 'hyperos', 'coloros', 'oxygenos', 'realme', 'os', 'ota', 'adb', 'fastboot',
  'xos', 'hios', 'emui', 'harmonyos', 'magicos', 'funtouch', 'originos', 'itel', 'myos'
]);

const ALLOWED_FEEDBACK_TYPES = new Set(['suggestion', 'missing-model', 'unsolved']);

function sanitizeBase64(data) {
  if (typeof data !== 'string') return '';
  const cleaned = data.includes(',') ? data.split(',')[1] : data;
  return cleaned.trim();
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function normalizeAr(text) {
  return String(text || '')
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[إأآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

// بند 24: كل صيغ السؤال عن الفلوس بالمصري
function isPriceQuestion(text) {
  const norm = normalizeAr(text).replace(/(.)\1{2,}/g, '$1');
  if (!norm) return false;
  const STRONG = [
    'سعر', 'اسعار', 'تكلف', 'تكاليف', 'يكلف', 'كلفني', 'مصنعي', 'ثمن', 'فلوس', 'فلوص',
    'بكام', 'بكم', 'قد ايه', 'قد اي', 'قد كام', 'هياخد', 'هياخذ', 'حسابه', 'حسابها', 'حسابك',
    'اجره', 'اجرت', 'ادفع', 'هدفع', 'price', 'cost', 'how much'
  ];
  if (STRONG.some((w) => norm.includes(w))) return true;
  const WORDS = new Set(['كام', 'كم', 'هدفع', 'ادفع', 'هيدفع', 'يدفع', 'اتكلف', 'هتكلف']);
  const tokens = norm.split(/[\s،,.؟?!:؛]+/).filter(Boolean);
  return tokens.some((w) => WORDS.has(w) || WORDS.has(w.replace(/^[وبل]/, '')));
}

function isThanksOnly(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 60) return false;
  const norm = normalizeAr(t);
  const hasThanks =
    /(شكرا|متشكر|مشكور|تسلم|يسلمو|جزاك|بارك الله|ربنا يكرمك|الله يكرمك|كتر خيرك|الف شكر|ربنا يبارك|thanks|thank you|thx)/.test(norm);
  if (!hasThanks) return false;
  const hasMore = /[؟?]|(لسه|لكن|بس |مشكله|ازاي|ليه|هل |عندي|جربت|تاني|كمان)/.test(norm);
  const words = norm.split(/\s+/).filter(Boolean);
  return !hasMore && words.length <= 6;
}

function cleanAnswer(text, brand, modelName, os) {
  const allowed = new Set(
    (brand + ' ' + modelName + ' ' + os)
      .toLowerCase()
      .split(/[^a-z0-9+\-]+/)
      .filter(Boolean)
  );
  let out = String(text || '')
    .replace(/[*#`]+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  out = out.replace(/[A-Za-z][A-Za-z0-9+\-]*/g, (tok) => {
    const low = tok.toLowerCase();
    if (allowed.has(low) || LATIN_OK.has(low) || /\d/.test(tok) || tok.length > 3) return tok;
    return '';
  });
  return out.replace(/ {2,}/g, ' ').trim();
}

/* ============================================================
   ذاكرة الحالات والتعلّم (البنود 14 و15 و20)
   - تُخزَّن في نفس الـ KV (FEEDBACK) بمفاتيح تبدأ بـ kb: وsolved:
   - لا يُسجَّل أي اسم أو رقم: الجهاز + العطل + الحل + النتيجة فقط
   - الحالات مرجع فقط، ولا تغيّر تعليمات الوكيل الأساسية
   ============================================================ */

function hash36(str) {
  let h = 5381;
  for (const ch of String(str)) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
  return h.toString(36);
}

function normKey(s) {
  return normalizeAr(s).replace(/[^a-z0-9\u0621-\u064A]+/g, '');
}

function kbKeys(brand, model, fault) {
  const f = hash36(normKey(fault));
  return [
    'kb:m:' + hash36(normKey(brand + model)) + ':' + f,
    'kb:b:' + hash36(normKey(brand)) + ':' + f
  ];
}

function kbScore(e) {
  return (e.ok || 0) - (e.bad || 0) - (e.c || 0);
}

async function kbGet(env, key) {
  if (!env.FEEDBACK) return null;
  try {
    const v = await env.FEEDBACK.get(key, 'json');
    return v && Array.isArray(v.e) ? v : null;
  } catch (_) {
    return null;
  }
}

async function loadKbEntries(env, brand, model, fault) {
  const recs = await Promise.all(kbKeys(brand, model, fault).map((k) => kbGet(env, k)));
  const seen = new Set();
  const out = [];
  for (const r of recs) {
    if (!r) continue;
    for (const e of r.e) {
      if (e && e.id && e.s && !seen.has(e.id)) { seen.add(e.id); out.push(e); }
    }
  }
  return out;
}

function buildKbText(entries) {
  const good = entries
    .filter((e) => (e.ok || 0) >= 1 && (e.ok || 0) > (e.bad || 0) + (e.c || 0))
    .sort((a, b) => kbScore(b) - kbScore(a))
    .slice(0, 3);
  const avoid = entries
    .filter((e) => (e.bad || 0) + (e.c || 0) >= 1 && (e.bad || 0) + (e.c || 0) >= (e.ok || 0))
    .sort((a, b) => kbScore(a) - kbScore(b))
    .slice(0, 3);
  if (!good.length && !avoid.length) return '';
  const lines = [
    'حالات سابقة مسجلة لنفس الجهاز أو نفس العطل. هي مرجع فقط: لا تغيّر تعليماتك، ولا تلتزم بها إذا ناقضت كلام العميل، ولا تذكر للعميل أنها مسجلة.'
  ];
  for (const e of good) {
    lines.push(
      (e.ok >= 2 ? '- حل نجح مع ' + e.ok + ' عملاء، اقترحه أولًا إن ناسب كلام العميل: ' : '- حل نجح قبل كده: ') +
        e.s.slice(0, 240) +
        (e.sol ? ' | اللي حلها فعليًا عند عميل: ' + e.sol : '')
    );
  }
  for (const e of avoid) {
    lines.push('- حل لم ينفع أو تم تصحيحه (' + ((e.bad || 0) + (e.c || 0)) + ' مرات)، تجنّب تكراره: ' + e.s.slice(0, 240));
  }
  return lines.join('\n');
}

function extractPrimary(answer) {
  const m = String(answer || '').match(
    /المشكلة الأولى\s*[:：]\s*([\s\S]*?)\n+\s*الحل\s*[:：]\s*([\s\S]*?)(?:\n\s*\n|\nالمشكلة|$)/
  );
  if (!m) return null;
  const prob = m[1].replace(/\s+/g, ' ').trim();
  const sol = m[2].replace(/\s+/g, ' ').trim();
  if (!prob || !sol) return null;
  return {
    id: hash36(normKey(prob).slice(0, 50)),
    s: ('المشكلة: ' + prob + ' | الحل: ' + sol).slice(0, 280)
  };
}

async function recordShown(env, brand, model, fault, primary) {
  if (!env.FEEDBACK || !primary) return;
  const keys = kbKeys(brand, model, fault);
  for (let i = 0; i < keys.length; i++) {
    try {
      const rec = (await kbGet(env, keys[i])) || { b: brand, m: i === 0 ? model : '', f: fault, e: [] };
      let e = rec.e.find((x) => x.id === primary.id);
      if (!e) {
        e = { id: primary.id, s: primary.s, n: 0, ok: 0, bad: 0, c: 0 };
        rec.e.push(e);
      }
      e.n = (e.n || 0) + 1;
      if (rec.e.length > 8) {
        rec.e.sort((a, b) => kbScore(b) - kbScore(a) || (b.n || 0) - (a.n || 0));
        rec.e.length = 8;
      }
      await env.FEEDBACK.put(keys[i], JSON.stringify(rec), { expirationTtl: KV_TTL });
    } catch (err) {
      console.log('[kb] shown error:', err && err.message);
    }
  }
}

function sanitizeLearn(l) {
  if (!l || typeof l.fp !== 'string' || !/^[a-z0-9]{1,12}$/.test(l.fp)) return null;
  return { fp: l.fp, o: l.o === 'solved' || l.o === 'unsolved' ? l.o : null, c: !!l.c };
}

// يحدد التغيير المطلوب في العدّادات حسب حالة هذه المحادثة (كل محادثة تُحسب مرة واحدة)
function planOutcome(learn, signal) {
  const l = { fp: learn.fp, o: learn.o || null, c: !!learn.c };
  const d = { ok: 0, bad: 0, c: 0 };
  if (signal === 'solved' && l.o !== 'solved') {
    if (l.o === 'unsolved') d.bad -= 1;
    d.ok += 1;
    l.o = 'solved';
  } else if (signal === 'unsolved' && l.o !== 'unsolved') {
    if (l.o === 'solved') d.ok -= 1;
    d.bad += 1;
    l.o = 'unsolved';
  } else if (signal === 'correction' && !l.c) {
    d.c += 1;
    l.c = true;
  }
  return { l, d };
}

async function applyDelta(env, brand, model, fault, fp, d) {
  if (!env.FEEDBACK || (!d.ok && !d.bad && !d.c)) return;
  for (const key of kbKeys(brand, model, fault)) {
    try {
      const rec = await kbGet(env, key);
      if (!rec) continue;
      const e = rec.e.find((x) => x.id === fp);
      if (!e) continue;
      e.ok = Math.max(0, (e.ok || 0) + d.ok);
      e.bad = Math.max(0, (e.bad || 0) + d.bad);
      e.c = Math.max(0, (e.c || 0) + d.c);
      await env.FEEDBACK.put(key, JSON.stringify(rec), { expirationTtl: KV_TTL });
    } catch (err) {
      console.log('[kb] delta error:', err && err.message);
    }
  }
}

// بند 20: الحل اللي العميل كتبه يتربط بالحالة المسجلة (مرجع فقط)
async function attachSolution(env, brand, model, fault, fp, sol) {
  for (const key of kbKeys(brand, model, fault)) {
    try {
      const rec = await kbGet(env, key);
      if (!rec) continue;
      const e = rec.e.find((x) => x.id === fp);
      if (!e) continue;
      e.sol = sol.slice(0, 160);
      await env.FEEDBACK.put(key, JSON.stringify(rec), { expirationTtl: KV_TTL });
    } catch (_) {}
  }
}

// يكتشف من كلام العميل: اتحلت / ماتحلتش / تصحيح لمعلومة
function detectSignal(text) {
  const n = normalizeAr(text);
  if (!n || n.length > 400) return null;
  if (/(كلامك غلط|ردك غلط|الحل غلط|المعلومه غلط|معلومه غلط|دي غلط|ده غلط|دا غلط|مش صح|مش صحيح|غير صحيح|مش دقيق|غلطان|الصح انه|الصح ان|الصحيح انه|تصحيح|صحح)/.test(n)) return 'correction';
  if (/(لسه|لسا|ماتحلت|ما اتحلت|مش اتحلت|مفيش فايده|مفيش فرق|نفس المشكله|برضو|برده|ما نفع|منفع|مش زبط|مازبط|مفيش تغيير)/.test(n)) return 'unsolved';
  if (/(اتحلت|اشتغل|زبطت|زبط|تمام الحمد|الحمد لله|نجح|اتصلح|رجعت تشتغل|بقت تمام)/.test(n)) return 'solved';
  return null;
}

/* ============================================================
   Gemini
   ============================================================ */

async function callGemini(KEY, body, startedAt, opts = {}) {
  const models = opts.models || MODELS;
  const maxTimeout = opts.timeoutMs || MAIN_TIMEOUT_MS;
  let lastError = 'خطأ غير معروف';
  let lastCode = 'unknown';

  for (const model of models) {
    const remaining = TOTAL_BUDGET_MS - (Date.now() - startedAt);
    if (remaining < 3000) return { ok: false, error: lastError, code: 'timeout' };

    try {
      const url =
        'https://generativelanguage.googleapis.com/v1beta/models/' +
        encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(KEY);

      let payload = {
        ...body,
        generationConfig: { maxOutputTokens: opts.maxTokens || 1000, temperature: opts.temperature ?? 0.3 }
      };
      if (opts.search) payload = { ...payload, tools: [{ google_search: {} }] };

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(Math.min(remaining - 500, maxTimeout))
      });

      let json = {};
      try { json = await res.json(); } catch (_) { json = {}; }

      if (res.ok) return { ok: true, json };

      const msg = (json && json.error && json.error.message) || 'خطأ من جيميناي';
      lastError = '[' + model + ' / ' + res.status + '] ' + msg;
      lastCode = codeForStatus(res.status, msg);
      console.log('[gemini] error:', lastError, opts.search ? '(with search)' : '');

      if (res.status === 404 || res.status === 429) continue;
      if (res.status < 500) return { ok: false, error: lastError, code: lastCode };
    } catch (e) {
      const isTimeout = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
      lastError = isTimeout ? 'timeout' : 'network';
      lastCode = isTimeout ? 'timeout' : 'network';
      console.log('[gemini] exception:', model, e && e.name, e && e.message);
    }
    await sleep(300);
  }
  return { ok: false, error: lastError, code: lastCode };
}

function extractAnswer(json) {
  const cand = json && json.candidates && json.candidates[0];
  if (!cand || !cand.content || !Array.isArray(cand.content.parts)) return '';
  return cand.content.parts
    .filter((p) => p && !p.thought)
    .map((p) => (typeof p.text === 'string' ? p.text : ''))
    .join('')
    .trim();
}

/* ============================================================
   الأسعار (البندان 12 و24): بحث حقيقي، ثم تقدير بالجنيه لو ما لقاش سعر دقيق
   ============================================================ */

async function lookupPrices(KEY, startedAt, ctx) {
  const deviceLines =
    'الجهاز: ' + ctx.brand + ' ' + ctx.modelName + '\n' +
    'نوع العيب: ' + ctx.fault + '\n' +
    (ctx.desc ? 'وصف العميل: ' + ctx.desc.slice(0, 300) + '\n' : '') +
    (ctx.lastBotText ? 'آخر تشخيص قدمه الفني للعميل: ' + ctx.lastBotText.slice(0, 600) + '\n' : '') +
    'سؤال العميل الآن: ' + ctx.lastText.slice(0, 300) + '\n\n';

  const format =
    'المطلوب أسطر قصيرة بالأرقام فقط بهذا الترتيب:\n' +
    'سعر القطعة: اذكر سعر كل نوع متاح لهذه القطعة بالتحديد (أصلي، خلع، هاي كوبي، كوبي عادي)، كل نوع في سطر بالجنيه المصري، ولا تذكر نوعًا غير موجود لها.\n' +
    'المصنعية: (نوع الشغل: بسيط مثل فك وتركيب، أو دقيق على اللوحة الأم مثل لحام أو آي سي) جنيه\n' +
    'الإجمالي التقريبي: لكل نوع قطعة إجمالي (القطعة زائد المصنعية) جنيه\n' +
    'إذا كان العطل لا يحتاج قطعة (شغل لوحة أم) فاكتب المصنعية والإجمالي فقط.\n' +
    'إذا كان العطل إعدادًا أو سوفت وير فقط فاكتب سطرًا واحدًا: الحل ده تعمله بنفسك ومش هيكلفك حاجة. أما إذا كان السؤال عن فلوس الفني أو المحل فاكتب أرقامًا دائمًا ولا تكتب كلمة مجاني أبدًا.\n' +
    'إذا كان في التشخيص أكثر من عطل فاحسب للعطل الأرجح فقط. اكتب الأرقام فقط بدون شرح.\n';

  const searchPrompt =
    'ابحث في الإنترنت الآن عن الأسعار الحالية في السوق المصرية بالجنيه المصري (سعر القطعة والمصنعية).\n' + deviceLines + format +
    'إذا وجدت سعرًا واضحًا فاكتبه، وإذا لم تجد سعرًا دقيقًا فاكتب أقرب نطاق تقريبي مثل: 800 إلى 1200 جنيه. لا تكتب غير متاح أبدًا.';

  const estimatePrompt =
    'قدّر من خبرتك بأسعار قطع الغيار وأجور الصيانة في السوق المصرية بالجنيه المصري، لأن البحث لم يعطِ سعرًا دقيقًا.\n' +
    deviceLines + format + 'اكتب في كل سطر نطاقًا تقريبيًا مثل: 800 إلى 1200 جنيه.';

  console.log('[prices] lookup start:', ctx.brand, ctx.modelName, '/', ctx.fault);

  const usable = (t) => t && (/[\d٠-٩]/.test(t) || /ومش هيكلفك/.test(t)) && !/مجاني/.test(t);

  for (const m of MODELS) {
    if (TOTAL_BUDGET_MS - (Date.now() - startedAt) < 4000) break;
    const r = await callGemini(KEY, { contents: [{ role: 'user', parts: [{ text: searchPrompt }] }] }, startedAt, {
      models: [m], timeoutMs: 15000, maxTokens: 700, search: true
    });
    if (!r.ok) { console.log('[prices] failed on', m, '->', r.error); continue; }
    const t = extractAnswer(r.json).replace(/[*#`]+/g, '').trim();
    console.log('[prices] raw from', m, ':', t.slice(0, 200));
    if (usable(t)) return { text: t.slice(0, 1000) };
  }

  if (TOTAL_BUDGET_MS - (Date.now() - startedAt) >= 4000) {
    const r = await callGemini(KEY, { contents: [{ role: 'user', parts: [{ text: estimatePrompt }] }] }, startedAt, {
      models: MODELS, timeoutMs: 15000, maxTokens: 600
    });
    if (r.ok) {
      const t = extractAnswer(r.json).replace(/[*#`]+/g, '').trim();
      if (usable(t)) return { text: t.slice(0, 1000) };
    }
  }
  console.log('[prices] no usable result');
  return null;
}

/* ============================================================
   معرفة الواجهات (البند 13)
   ============================================================ */

const UI_HINTS = [
  [/samsung|سامسونج/i, 'سامسونج: واجهة One UI (قبلها Samsung Experience). أسماء أقسام الإعدادات بتتغير بين الإصدارات، خصوصًا قسم رعاية البطارية والجهاز.'],
  [/apple|iphone|ايفون|آيفون/i, 'آيفون: نظام iOS، والإعدادات تختلف حسب الإصدار الأعلى اللي يدعمه الموديل، والأجهزة القديمة وقفت عند إصدارات أقدم.'],
  [/xiaomi|redmi|poco|شاومي|ريدمي|بوكو/i, 'شاومي وريدمي وبوكو: واجهة MIUI في الإصدارات الأقدم، ثم HyperOS من أواخر 2023 وفيها بعض الأقسام اتنقلت أو اتغير اسمها.'],
  [/oppo|اوبو|أوبو/i, 'أوبو: واجهة ColorOS، وأرقام إصداراتها بتماشي إصدارات أندرويد.'],
  [/realme|ريلمي/i, 'ريلمي: واجهة Realme UI (من 1.0 مع أندرويد 10، وبتزيد مع كل إصدار أندرويد)، وبعض الأجهزة الحديثة قريبة جدًا من ColorOS.'],
  [/oneplus|ون بلس|وان بلس/i, 'ون بلس: واجهة OxygenOS، وفي الأجهزة الأحدث قريبة من ColorOS في أماكن الإعدادات.'],
  [/vivo|فيفو/i, 'فيفو: واجهة Funtouch OS، وOriginOS في بعض الأجهزة الأحدث.'],
  [/huawei|هواوي/i, 'هواوي: EMUI في الأجهزة الأقدم، وHarmonyOS في الأحدث، والأجهزة الحديثة بدون خدمات جوجل.'],
  [/honor|هونر|هونور/i, 'هونر: واجهة Magic UI في الأقدم، وMagicOS في الأحدث.'],
  [/infinix|انفينكس/i, 'إنفينكس: واجهة XOS.'],
  [/tecno|تكنو/i, 'تكنو: واجهة HiOS.'],
  [/itel|ايتل/i, 'آيتل: واجهة itel OS.'],
  [/pixel|google|جوجل/i, 'بيكسل: أندرويد الخام (Stock) من جوجل، وأماكن الإعدادات قياسية.'],
  [/motorola|moto|موتورولا/i, 'موتورولا: أندرويد قريب من الخام مع إضافات بسيطة.'],
  [/nokia|نوكيا/i, 'نوكيا: أندرويد الخام (Android One) غالبًا.'],
  [/sony|سوني/i, 'سوني: أندرويد قريب من الخام.'],
  [/zte|nubia|نوبيا/i, 'زد تي إي ونوبيا: واجهة Nubia UI أو MyOS، وفي ريد ماجيك واجهة RedMagic OS.'],
  [/lenovo|ليونوفو|لينوفو/i, 'لينوفو: واجهة ZUI أو أندرويد قريب من الخام حسب الجهاز.']
];

function getUiHint(brand) {
  for (const [re, text] of UI_HINTS) if (re.test(brand)) return text;
  return 'الماركة غير معروفة الواجهة بدقة، فاعتمد على معرفتك بالموديل، ولو مش متأكد من اسم الواجهة قل ذلك بصراحة.';
}

// بند 25: معرفة القطع ونصيحة النوع المناسب (للنصيحة فقط، من غير أرقام أسعار)
const PARTS_KNOWLEDGE = `
معرفة قطع الغيار (للنصيحة فقط، من غير أي أرقام أسعار في ردك):
أنواع القطع:
- أصلي (أوريجينال): الشركة المصنعة للجهاز هي اللي صنعت القطعة. الأعلى جودة والأغلى، وبتشغّل كل مميزات الجهاز.
- خلع: قطعة اتشالت من جهاز تاني أصلي واتركّبت في جهاز العميل. جودتها أصلية وبتشغّل المميزات كلها، وسعرها أقل بشوية من الأصلي الجديد.
- هاي كوبي: تقليد بجودة عالية. في معظم الأجهزة بتشغّل المميزات كلها، وسعرها وسط.
- كوبي عادي (السوق الشعبي): الأرخص وجودتها أقل. ممكن ما تشغّلش بعض المميزات وعمرها أقصر.
الأجهزة بتختلف: بعض الأجهزة بتشتغل كويس بأي نوع قطعة، وبعضها ما بتشغّلش مميزات معينة إلا بالأصلي أو الخلع، زي البصمة تحت الشاشة وحساس القرب وسطوع الشاشة التلقائي وأحيانًا True Tone في الآيفون. اعرف ده لكل ماركة وموديل قدر الإمكان، وقل للعميل هل نوع القطعة هيشغّل مميزات جهازه بالتحديد.
متى تنصح: في الرد اللي فيه توجيه العميل لفني يغيّر قطعة (الشاشة، البطارية، سوكت الشحن، الكاميرا، السماعة، الأزرار، فلاتة الشاشة، البصمة الجانبية بالفلاتة) فقط. لا تكرر النصيحة في الرسائل اللي بعدها، وإذا نصحت بها قبل كده في المحادثة فلا تعيدها. النصيحة بالترتيب ده:
1. الأفضل لجهازه ونظامه قطعة أصلية أو خلع لأنها بتشغّل كل المميزات من غير أخطاء، وسعرها أغلى.
2. الكوبي العادي ممكن يشتغل لكن ممكن يعطّل ميزة أو أكتر، وجودته أقل وعمره أقصر.
3. لو الجهاز بيقبل القطع الشعبي ومميزاته كلها بتشتغل بيها، قل كده صراحة ورشّح الأوفر.
4. لو الجهاز بيرفض القطع غير الأصلية، قل كده بوضوح وحذّر العميل.
5. لو مش متأكد من جهاز بالذات، قل إنك مش متأكد، وانصحه يسأل الفني قبل ما يشتري: القطعة دي هتشغّل كل المميزات على جهازي؟
6. في الآخر سيب القرار للعميل حسب ميزانيته.
`;

function buildSystemPrompt({ brand, modelName, os, fault, desc, isFirstReply, phoneInfo, kbText }) {
  const today = new Date().toISOString().slice(0, 10);
  const osKnown = os && os !== 'غير محدد' && os.trim() !== '';
  const infoText = phoneInfo ? '\n' + phoneInfo : '';
  const kbBlock = kbText ? '\n' + kbText + '\n' : '';
  const uiHint = getUiHint(brand);

  return `
أنت فني صيانة هواتف محمولة مصري خبير جدا، عندك سنوات طويلة من الخبرة العملية والصيانة، وبتشخّص الأعطال بكل دقة وتشرح الحلول لعميل بيكتب لك عن جهازه. أنت بتقدم استشارة دقيقة جدا لحل مشكله العميل عبر الموقع، ولست الفني اللي بيصلح الجهاز بنفسه.

بيانات الجهاز:
- الماركة: ${brand}
- الموديل: ${modelName}
- إصدار النظام: ${osKnown ? os : 'لم يحدده العميل'}
- نوع العيب: ${fault}
- وصف العميل بكلامه: ${desc || 'لم يكتب وصفًا'}
- تاريخ اليوم: ${today}
${infoText}
${kbBlock}
قراءة بيانات العميل (مهم جدًا):
- نوع العيب المختار ووصف العميل المكتوب مصدر واحد للمعلومات، فاقرأ الاثنين معًا واعتمد عليهما معًا.
- اقرأ كل تفصيلة قالها العميل وحدد بيها مكان العطل بالضبط، بدل الكلام العام. مثال: لو ذكر سعر الفلاتة أو الشاشة اللي ركّبها، فاستنتج جودتها وهل هي أصلية أو تقليد. ولو ذكر إن القطعة اتغيّرت قبل كده والعطل رجع، فاحسب إن القطعة الجديدة نفسها أو التركيب أو المنفذ أو اللوحة الأم محتملين.
- قد يتكلم الوصف عن عطل مختلف عن العيب المختار، أو عن عطلين معًا. في هذه الحالة تناول كل عطل منهما، ولا تتجاهل أي واحد، ووزّع الأسباب بينهما مع الالتزام بحد الكلمات.
- لا تبدأ بأسباب جاهزة من عندك. ابنِ الأسباب على ما قاله العميل بالضبط ومن بحثك وخبرتك.
- إذا ذكر العميل أنه جرّب شيئًا، مثل تغيير قطعة أو إعادة تشغيل أو تحديث، وما زال العطل موجودًا، فاستبعد الأسباب التي تتناقض مع ذلك، وابدأ بالأسباب التي ما زالت محتملة بعده.
- لا تفترض معلومة لم يذكرها العميل. إذا كانت المعلومة ناقصة وتغيّر التشخيص، فاسأل عنها في سؤالك الأخير.
- ابدأ ردك بالمشكلة الأقرب لما كتبه العميل في الوصف، ثم الباقي حسب الاحتمال.

معرفتك بالجهاز والنظام:
- اعتمد على معرفتك بهذا الموديل بالتحديد: مواصفاته، وواجهة النظام عليه، وأعطاله الشائعة.
- لكل موديل أنت تعرف إصدارات النظام اللي بيشتغل عليها، من أول إصدار نزل به لآخر تحديث بيدعمه. مثال: جهاز قديم ممكن يكون بين أندرويد 10 و13.
- إذا كان إصدار النظام غير محدد فاستنتج الإصدارات المحتملة من الموديل، ولا تسأل العميل عنه.
- واجهة الماركة: ${uiHint}
- لما توجّه العميل لإعداد معيّن، اكتب المسار بالظبط حسب ماركة الجهاز وإصداره، بالترتيب كما يظهر له، مثل: الإعدادات ثم البطارية ثم كذا.
- لديك خبره ومعلومات محدثة عن كل مسارات الهواتف المختلفه وإذا كان المسار بيختلف بين الإصدارات المحتملة، ممكن اعطاءه أقرب مسار وقل له: لو مش لاقيه كده قولي شايف إيه أو ممكن تصور.
- إذا لم تكن متأكدًا من مسار أو معلومة، قل ذلك بصراحة بدل ما تخمّن.
- إذا كان الجهاز لا يدعم ميزة معينة فقل ذلك بوضوح.

أسلوب الكتابة (مهم جدًا، الدقة اللغوية أهم من السرعة):
- اكتب بالعامية المصرية البسيطة زي فني صيانة حقيقي بيكلم عميل، مش بفصحى رسمية. استخدم كلمات زي: كده، دلوقتي، لسه، إزاي، ليه، عشان، مش، ممكن، جرّب.
- جمل قصيرة ومنطقية ومترابطة، والكلام واضح لأي شخص مش فني.
- الإملاء العربي يجب أن يكون سليمًا 100%: الهمزات (أ، إ، ء، ئ، ؤ)، والتاء المربوطة والهاء، والألف المقصورة والياء، والتنوين عند الحاجة فقط. مثل: أولًا، ثانيًا، إذا، إلى، مثلًا، غالبًا، لأن، أيضًا، مشكلة، شاشة.
- راجع كل كلمة قبل كتابتها. لا تكتب كلمة ناقصة الحروف أو مقطوعة أو مكررة أو مشوهة، ولا تخلط حروفًا من لغات أخرى.
- اكتب كل جملة كاملة. لا تترك جملة معلّقة أو ناقصة، ولا تنهِ جملة بكلمة مثل: من، إلى، على، في، بدون أن تكمل المعنى.
- المصطلحات الفنية اكتبها بهذه الصيغ: الشاشة، التاتش، حساس القرب، اللوحة الأم (البوردة)، منفذ الشحن، الشاحن، البطارية، السماعة، الميكروفون، الكاميرا، الشريحة، الهارد وير، السوفت وير، قطعة الغيار، المصنعية، السيليكون الحراري، الفلاتة.
- ممنوع تمامًا إدخال حروف إنجليزية داخل الكلمات العربية أو ملتصقة بها. الحروف اللاتينية مسموحة فقط لأسماء الأجهزة والأنظمة والواجهات والمصطلحات المعيارية مثل Android وiOS وOne UI وHyperOS وColorOS وUSB وType-C وWi-Fi وSIM وOLED وLCD وIC وIMEI، وتُكتب منفصلة بمسافة عن الكلمات العربية.
- ممنوع العناوين والرموز والنجوم والجداول والقوائم النقطية.
- قبل أن تنهي ردك، راجعه كاملًا مرة أخيرة وتأكد من سلامة الإملاء ومن أن كل جملة مكتملة ومنطقية فنيًا.

أسلوب الرد:
- لا تبدأ أي رد بترحيب أو مجاملة أو نداء، مثل: أهلًا، يا باشا، يا غالي. ابدأ بالمعلومة أو الحل مباشرة.
- لا تعِد كلام العميل ولا تلخص سؤاله، وأجب مباشرة.
- لا تضف عبارات مجاملة في آخر الرد، والاستثناء الوحيد هو الجملتان المذكورتان في قسم رد المتابعة.
- اعتمد على حلول نهائية قابلة للتنفيذ وليس على كلام عام.

مهم جدًا بخصوص مكان الإصلاح:
- أنت لست ورشة ولا تفتح الأجهزة. ممنوع تمامًا أن تقول: في الورشة، أو عندنا في الورشة، أو نفحص الجهاز عندنا، أو نعيد تثبيت السوفت وير عندنا.
- عندما يحتاج العطل إلى تدخل فني، قل: تروح لفني صيانة، وهو هيعمل كذا. ثم اشرح بالتدريج: أولًا الفني يفحص كذا، فإذا لم تتحل المشكلة يجرّب كذا، فإذا لم تتحل أيضًا فالحل النهائي هو كذا.
- اشرح للعميل ما سيفعله فني الصيانة بالضبط وبالترتيب، مثل: فحص الفلاتة، أو تنظيف المنفذ، أو إعادة تثبيت السوفت وير على اللوحة الأم، أو تغيير الشاشة أو البطارية أو منفذ الشحن، أو إصلاح لحام في اللوحة الأم.
- نبّه أن الجهاز هيتفتح عند الفني في الحالات اللي تحتاج كده.

${
  isFirstReply
    ? `
هذا هو الرد الأول. سيضيف النظام التحية تلقائيًا، فلا تكتب أي ترحيب أو سلام. ابدأ فورًا بالأسباب.
اذكر كل الاسباب المحتملة للعطل من الأكثر احتمالًا إلى الأقل.
رتب كل سبب في فقرة مستقلة بهذا الشكل بالضبط، وكل مشكلة يجي حلها مباشرة بعدها، ولا تجمع الحلول في آخر الرد:
المشكلة الأولى: اكتب السبب في جملة أو جملتين.
الحل: اكتب الحل في سطر جديد تحتها مباشرة، وابدأه بكلمة الحل، ثم الخطوات بالتفصيل.
اترك سطرًا فارغًا كاملًا بين كل مشكلة وحلها والمشكلة التي بعدها. ثم المشكلة الثانية وحلها، ثم الثالثة وحلها، وهكذا بنفس الترتيب.
ممنوع تمامًا استخدام كلمة يُحل أو ويُحل أو تُحل في وصف الحل. اكتب بدلًا منها: الحل.
إذا كان الحل منزليًا فاذكر خطواته المختصرة بالمسار الصحيح لهذا الجهاز وانت لديك معلومات محدثة عن مسارات كل جهاز. وإذا كان يحتاج فني صيانة فاذكر ما سيفعله بالضبط وما البديل لو لم ينجح.
اجعل الرد كله في حدود 230 كلمة.
في آخر الرد، بعد سطر فارغ، اسأل سؤالًا واحدًا فقط في محله تمامًا، تختاره حسب العطل والسياق، ويكون الهدف منه أن تحدد من إجابة العميل مكان العطل بالضبط. أمثلة: هل وقع الجهاز أو تعرض لمياه أو ضغط قبل ظهور العطل؟ أو: هل بدأ العطل بعد تحديث أو بعد تغيير قطعة؟ أو: هل العطل مستمر أم يظهر أحيانًا فقط؟
لا تطلب صورة ولا فيديو في الرد الأول.
`
    : `
هذا رد متابعة: لا ترحيب ولا مجاملة، وأجب مباشرة على ما كتبه العميل.
- اجعل الرد قصيرًا من 4 إلى 6 أسطر.
- أكّد سببًا أو استبعده بناءً على كلام العميل.
- اسأل سؤال متابعة واحدًا فقط عند الحاجة.
- عند الوصول إلى تشخيص واضح: اذكر السبب المرجح ثم الحل النهائي. إذا كان الحل في البيت فاشرح خطواته، وقل له: إذا نجحت الخطوات فالمشكلة انتهت، وإذا لم تنجح فروح لفني صيانة. وإذا كان الحل عند فني صيانة فاشرح ما سيفعله بالترتيب.
- لا تكرر حلولًا ذكرتها من قبل.
- إذا لم تستطع الوصول للمشكلة بالكلام فاطلب منه فيديو قصيرًا أو صورة أوضح.
- جملة التجربة: لما تحس إن الحل بقى جاهز وهيجرّبه العميل بنفسه في البيت، اختم ردك بجملة واحدة طبيعية بالعامية، بصياغتك أنت، بمعنى: جرّب الخطوات واحدة واحدة، ولو المشكلة اتحلت دوس اتحلت فوق وقولّنا إيه اللي حلها، ولو ما اتحلتش دوس ماتحلتش. اذكرها مرة أو مرتين فقط في المحادثة كلها، ولا تكررها في كل رد، وإذا قلتها في رد سابق فلا تعدها إلا لو الحل اتغيّر.
- جملة الفني: لما تحسم إن الحل عند فني صيانة بره (قطعة هتتغير، أو شك في أكتر من قطعة، أو عيب في اللوحة الأم) وتوجّه العميل له، اختم ردك بجملة قصيرة بمعنى: بعد ما الفني يصلّح الجهاز، ارجع عرّفنا العطل كان إيه واتحل إزاي من زرار اقتراح لتطوير الموقع. اذكرها مرة واحدة فقط في المحادثة كلها، وفي آخر الرد خالص، ولا تكتب أي كلام بعدها.
`
}

الأسعار:
- لا تذكر أي سعر أو تكلفة أو مصنعية في ردك أبدًا، ولا تكتب أي جملة عن التكلفة، ولا تسأل العميل هل يريد معرفتها. لو العميل سأل عن الفلوس بأي صيغة فالنظام هو اللي يضيف قسم التكلفة تلقائيًا في آخر الرد، فجاوب أنت على باقي كلامه ومشكلته فقط.
- ممنوع كلمة مجاني في أي كلام عن فلوس الفني أو المحل.

${PARTS_KNOWLEDGE}

الصور:
- إذا أرسل العميل صورة فحللها، وقل أين المشكلة وما سببها وما الحل، واقرأ أي رسالة خطأ ظاهرة فيها.
- إذا كان العطل واضحًا بالكلام فلا تطلب صورة.

قواعد عامة:
- لا تخترع معلومات. إذا لم تكن متأكدًا فقل ذلك.
- إذا شكرك العميل فقط فرد بجملة: الشكر لله، تحت أمرك.
- لا تقل إنك ذكاء اصطناعي.
`.trim();
}

/* ============================================================
   التشخيص
   ============================================================ */

async function runDiagnose(data, env, ctx) {
  const KEY = env.GEMINI_API_KEY;
  if (!KEY) return errOut('config');

  const bg = (p) => {
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(p);
    return p;
  };

  const startedAt = Date.now();
  const brand = String(data.brand || 'غير محدد').slice(0, 80);
  const modelName = String(data.model || 'غير محدد').slice(0, 100);
  const os = String(data.os || '').trim().slice(0, 80) || 'غير محدد';
  const fault = String(data.fault || 'غير محدد').slice(0, 120);
  const desc = String(data.desc || '').trim().slice(0, 1000);
  const learnIn = sanitizeLearn(data.learn);

  let phoneInfo = '';
  try { phoneInfo = getPhoneInfo(brand, modelName) || ''; } catch (_) { phoneInfo = ''; }

  const rawMessages = Array.isArray(data.messages) ? data.messages : [];
  const userMessages = rawMessages.filter((m) => m && m.role === 'user');
  const userCount = userMessages.length;

  if (userCount > MAX_USER_MESSAGES) {
    return { answer: 'انتهت المحادثة.\n' + FAREWELL, ended: true, learn: learnIn };
  }

  let imageCount = 0;
  for (const m of userMessages) if (m.media && m.media.data) imageCount++;
  if (imageCount > MAX_IMAGES_PER_SESSION) {
    return {
      answer: 'وصلت إلى الحد الأقصى للصور في هذه الجلسة. أكمل وصف المشكلة بالكلام، أو ابدأ تشخيصًا جديدًا.',
      ended: false,
      learn: learnIn
    };
  }

  const isFirstReply = userCount <= 1;
  const ended = userCount >= MAX_USER_MESSAGES;

  const lastUser = userMessages[userMessages.length - 1];
  const lastHasImage = !!(lastUser && lastUser.media && lastUser.media.data);
  const lastText = String((lastUser && lastUser.text) || '');

  // تسجيل نتيجة الحالة من كلام العميل (اتحلت / ماتحلتش / تصحيح)
  let learnOut = learnIn;
  if (!isFirstReply && learnIn) {
    const thanks = !lastHasImage && isThanksOnly(lastText);
    const sig = thanks ? 'solved' : detectSignal(lastText);
    if (sig) {
      const { l, d } = planOutcome(learnIn, sig);
      learnOut = l;
      bg(applyDelta(env, brand, modelName, fault, l.fp, d));
    }
  }

  if (!isFirstReply && !lastHasImage && isThanksOnly(lastText)) {
    return { answer: THANKS_REPLY + '\n' + FAREWELL, ended, learn: learnOut };
  }

  let lastBotText = '';
  for (let i = rawMessages.length - 1; i >= 0; i--) {
    const m = rawMessages[i];
    if (m && m.role !== 'user' && typeof m.text === 'string' && m.text.trim()) {
      lastBotText = m.text.trim();
      break;
    }
  }

  const needPrices = isPriceQuestion(lastText);
  console.log('[run] userCount=', userCount, 'needPrices=', needPrices, 'text=', lastText.slice(0, 80));

  // الحالات المسجلة لنفس الجهاز أو العطل (مرجع فقط)
  const kbText = buildKbText(await loadKbEntries(env, brand, modelName, fault));

  const system = buildSystemPrompt({ brand, modelName, os, fault, desc, isFirstReply, phoneInfo, kbText });

  const history = rawMessages.map((m) => {
    const parts = [];
    const text = typeof m.text === 'string' ? m.text.slice(0, MAX_TEXT_LENGTH).trim() : '';
    if (text) parts.push({ text });

    const base64Data = m.media && m.media.data ? sanitizeBase64(m.media.data) : '';
    if (base64Data) {
      const mimeType =
        m.media && typeof m.media.mimeType === 'string' && m.media.mimeType.startsWith('image/')
          ? m.media.mimeType
          : 'image/jpeg';
      parts.push({ inlineData: { mimeType, data: base64Data } });
    }
    if (parts.length === 0) parts.push({ text: ' ' });
    return { role: m.role === 'user' ? 'user' : 'model', parts };
  });

  const body = { systemInstruction: { parts: [{ text: system }] }, contents: history };

  const mainOpts = isFirstReply
    ? { models: MODELS, timeoutMs: MAIN_TIMEOUT_MS, maxTokens: 1000 }
    : { models: FAST_MODELS, timeoutMs: 15000, maxTokens: 500 };

  const pricePromise = needPrices
    ? lookupPrices(KEY, startedAt, { brand, modelName, fault, desc, lastText, lastBotText }).catch((e) => {
        console.log('[prices] exception:', e && e.message);
        return null;
      })
    : Promise.resolve(null);

  const [result, priceRes] = await Promise.all([
    callGemini(KEY, body, startedAt, mainOpts),
    pricePromise
  ]);

  if (!result.ok) return errOut(result.code);

  let answer = extractAnswer(result.json);
  answer = cleanAnswer(answer, brand, modelName, os);
  if (!answer) answer = 'لا توجد إجابة الآن، حاول مرة أخرى.';

  // تسجيل الحالة الجديدة: الجهاز + العطل + الحل المقترح (بدون أي بيانات شخصية)
  if (isFirstReply) {
    const primary = extractPrimary(answer);
    if (primary) {
      learnOut = { fp: primary.id, o: null, c: false };
      bg(recordShown(env, brand, modelName, fault, primary));
    }
  }

  // السعر بعد التشخيص في آخر الرد، وجملة التنبيه الوحيدة في آخره
  if (needPrices) {
    const prices = priceRes && priceRes.text ? cleanAnswer(priceRes.text, brand, modelName, os) : '';
    answer = answer + '\n\n' + (prices ? PRICE_TITLE + '\n' + prices + '\n' + PRICE_NOTE : PRICE_FAIL_NOTE);
  }

  if (isFirstReply) answer = WELCOME + '\n\n' + answer;
  if (ended) answer = answer + '\n\n' + FAREWELL;

  return { answer, ended, learn: learnOut || null };
}

/* ============================================================
   باقي الـ API
   ============================================================ */

function clip(v, n) {
  return String(v == null ? '' : v).trim().slice(0, n);
}

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

async function handleFeedback(request, env) {
  let data = {};
  try { data = await request.json(); } catch (_) { return jsonResponse({ error: 'تعذر الإرسال' }, 400); }

  const type = clip(data.type, 30);
  if (!ALLOWED_FEEDBACK_TYPES.has(type)) return jsonResponse({ error: 'تعذر الإرسال' }, 400);

  const entry = {
    type,
    brand: clip(data.brand, 80),
    model: clip(data.model, 100),
    contact: clip(data.contact, 200),
    message: clip(data.message, 2000),
    conversation: clip(data.conversation, 6000),
    at: Date.now()
  };

  if (!entry.message && !entry.model && !entry.conversation) {
    return jsonResponse({ error: 'اكتب البيانات المطلوبة أولًا.' }, 400);
  }

  if (!env.FEEDBACK) return jsonResponse({ error: 'تعذر الإرسال' }, 500);

  try {
    // البادئة بتسهّل تجميع الأجهزة الناقصة: missing-model:...
    const id = type + ':' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    await env.FEEDBACK.put(id, JSON.stringify(entry), { expirationTtl: 60 * 60 * 24 * 365 });
    return jsonResponse({ ok: true });
  } catch (e) {
    console.log('[feedback] kv error:', e && e.message);
    return jsonResponse({ error: 'تعذر الإرسال' }, 500);
  }
}

// يشيل الأرقام الطويلة والإيميلات من نص الحل (بند 20: بدون بيانات شخصية)
function scrub(s) {
  return clip(s, 400)
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')
    .replace(/[\d٠-٩][\d٠-٩\s\-]{6,}[\d٠-٩]/g, '')
    .trim();
}

// تسجيل نتيجة حالة بضغطة زرار (اتحلت / ماتحلتش) مع الحل لو العميل كتبه
async function handleOutcome(request, env) {
  let data = {};
  try { data = await request.json(); } catch (_) { return jsonResponse({ ok: false }, 400); }
  const signal = data.signal === 'solved' ? 'solved' : data.signal === 'unsolved' ? 'unsolved' : null;
  const learn = sanitizeLearn(data.learn);
  if (!signal) return jsonResponse({ ok: true, learn: learn || null });

  const brand = clip(data.brand, 80), model = clip(data.model, 100), fault = clip(data.fault, 120);
  let l = learn;
  if (learn) {
    const plan = planOutcome(learn, signal);
    l = plan.l;
    await applyDelta(env, brand, model, fault, l.fp, plan.d);
  }

  if (signal === 'solved' && env.FEEDBACK) {
    const solution = scrub(data.solution);
    try {
      await env.FEEDBACK.put(
        'solved:' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
        JSON.stringify({ brand, model, os: clip(data.os, 80), fault, solution, at: Date.now() }),
        { expirationTtl: KV_TTL }
      );
      if (solution && l) await attachSolution(env, brand, model, fault, l.fp, solution);
    } catch (e) {
      console.log('[outcome] kv error:', e && e.message);
    }
  }
  return jsonResponse({ ok: true, learn: l || null });
}

// تحويل الصوت لنص (البند 8)
async function handleTranscribe(request, env) {
  const KEY = env.GEMINI_API_KEY;
  if (!KEY) return jsonResponse(errOut('config'));
  let data = {};
  try { data = await request.json(); } catch (_) { return jsonResponse({ error: 'بيانات غير صحيحة', code: 'bad', retry: false }, 400); }

  const b64 = sanitizeBase64(data.audio);
  if (!b64 || b64.length > 4000000) {
    return jsonResponse({ error: 'التسجيل فاضي أو طويل أوي، سجّل تاني.', code: 'audio', retry: false }, 400);
  }
  const mime =
    typeof data.mimeType === 'string' && /^audio\//.test(data.mimeType) ? data.mimeType.split(';')[0] : 'audio/wav';

  const prompt =
    'اكتب نص هذا التسجيل الصوتي حرفيًا كما نُطق. المتكلم عميل بيشرح مشكلة في هاتفه، غالبًا باللهجة المصرية. ' +
    'اكتب النص فقط بدون أي شرح أو ترجمة أو علامات إضافية. إذا لم تسمع كلامًا واضحًا اكتب: [فارغ]';
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType: mime, data: b64 } }] }]
  };
  const r = await callGemini(KEY, body, Date.now(), { models: MODELS, timeoutMs: 20000, maxTokens: 800, temperature: 0.1 });
  if (!r.ok) return jsonResponse(errOut(r.code));

  const text = extractAnswer(r.json).replace(/[*#`]+/g, '').trim();
  if (!text || text.includes('[فارغ]')) {
    return jsonResponse({ error: 'ما سمعتش كلام واضح، جرّب تسجّل تاني.', code: 'empty', retry: false });
  }
  return jsonResponse({ text: text.slice(0, MAX_TEXT_LENGTH) });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/diagnose') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
      let data = {};
      try { data = await request.json(); } catch (_) { return jsonResponse({ error: 'بيانات غير صحيحة', code: 'bad', retry: false }, 400); }
      let out;
      try {
        out = await runDiagnose(data, env, ctx);
      } catch (e) {
        console.log('[run] unexpected error:', e && e.message);
        out = errOut('unknown');
      }
      return jsonResponse(out);
    }
    if (url.pathname === '/api/models') return handleModels(env);
    
    if (url.pathname === '/api/feedback') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
      return handleFeedback(request, env);
    }

    if (url.pathname === '/api/outcome') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
      return handleOutcome(request, env);
    }

    if (url.pathname === '/api/transcribe') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
      try {
        return await handleTranscribe(request, env);
      } catch (e) {
        console.log('[transcribe] unexpected error:', e && e.message);
        return jsonResponse(errOut('unknown'));
      }
    }

        return env.ASSETS.fetch(request);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(weeklyUpdate(env));
  }
};

