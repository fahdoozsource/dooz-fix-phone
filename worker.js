import { getPhoneInfo } from './src/data/index.js';
import { robotsTxt, sitemapXml, withSeoTags, GOOGLE_VERIFY_PATH, googleVerify } from './src/seo.js';
import { getKnowledge } from './src/data/knowledge.js';
import { getStr, DEFAULT_LANG, normLang } from './src/strings.js';
import { loadKbEntries, buildKbText, recordShown, sanitizeLearn, planOutcome, applyDelta } from './src/kb.js';
import { errOut } from './src/gemini.js';
import { formatPrices } from './src/prices.js';
import { loadProfile, researchProfile } from './src/profile.js';
import { makeCtx, runAgent, STATUS } from './src/core/contract.js';
import { receptionist } from './src/agents/receptionist.js';
import { techExpert } from './src/agents/tech-expert.js';
import { pricing } from './src/agents/pricing-agent.js';
import { editor } from './src/agents/editor-agent.js';
import { assembler } from './src/agents/assembler.js';
import { handleFeedback, handleOutcome, handleTranscribe, handleTts, jsonResponse } from './src/api.js';
import { weeklyUpdate, handleModels } from './src/weekly.js';
import { weeklyDigest } from './src/agents/weekly-analyst.js';
import { rateLimited, tooMany, dailyQuota } from './src/agents/watchdog.js';
import { researchPopular } from './src/agents/phone-researcher.js';

const MAX_USER_MESSAGES = 6;

// ملخص المحادثة للأسعار: عشان "هيكلف كام؟" يتفهم على القطعة اللي اتكلمنا عنها
function buildConvo(rawMessages) {
  const clipMid = (s, n) => {
    const t = String(s || '').trim();
    return t.length > n ? t.slice(0, n >> 1) + ' ... ' + t.slice(-(n >> 1)) : t;
  };
  return rawMessages
    .slice(-8)
    .map((m) => (m && m.role === 'user' ? 'العميل: ' + clipMid(m.text, 300) : 'الفني: ' + clipMid(m && m.text, 1400)))
    .filter((x) => x.length > 12)
    .join('\n')
    .slice(0, 5000);
}
const MAX_IMAGES_PER_SESSION = 5;

// مفتاح صاحب الموقع (سر OWNER_KEY في Cloudflare): بيعدّي حدود التشخيصات والرسائل والصور
function ownerKeyMatches(key, env) {
  const k = String(key || '').trim();
  const s = String(env.OWNER_KEY || env.OWNERCUSTOM_KEY || '').trim();
  if (!s || k.length !== s.length) return false;
  let d = 0;
  for (let i = 0; i < s.length; i++) d |= k.charCodeAt(i) ^ s.charCodeAt(i);
  return d === 0;
}
function isOwnerRequest(request, env) {
  return ownerKeyMatches(request.headers.get('X-Owner-Key'), env);
}

async function runDiagnose(data, env, ctx, ip, owner) {
  const lang = normLang(data.lang);
  const S = getStr(lang);
  const KEY = env.GEMINI_API_KEY;
  if (!KEY) return errOut('config', lang);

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

  let staticInfo = '';
  try { staticInfo = getPhoneInfo(brand, modelName) || ''; } catch (_) { staticInfo = ''; }

  try { staticInfo = [staticInfo, getKnowledge(brand, modelName, fault + ' ' + desc)].filter(Boolean).join('\n'); } catch (_) {}

  const rawMessages = Array.isArray(data.messages) ? data.messages : [];
  const userMessages = rawMessages.filter((m) => m && m.role === 'user');
  const userCount = userMessages.length;

  if (!owner && userCount > MAX_USER_MESSAGES) {
    return { answer: S.ended + '\n' + S.farewell, ended: true, learn: learnIn };
  }

  let imageCount = 0;
  for (const m of userMessages) if (m.media && m.media.data) imageCount++;
  if (!owner && imageCount > MAX_IMAGES_PER_SESSION) return { answer: S.imgLimit, ended: false, learn: learnIn };

  const isFirstReply = userCount <= 1;
  const ended = !owner && userCount >= MAX_USER_MESSAGES;

  const lastUser = userMessages[userMessages.length - 1];
  const lastHasImage = !!(lastUser && lastUser.media && lastUser.media.data);
  const lastText = String((lastUser && lastUser.text) || '');

  const desk = await runAgent('receptionist', receptionist, makeCtx({ lastText, lastHasImage, isFirstReply }));
  const intent = desk.status === STATUS.OK ? desk.data : { thanksOnly: false, signal: null, priceQuestion: false };

  let learnOut = learnIn;
  if (learnIn && intent.signal) {
    const { l, d } = planOutcome(learnIn, intent.signal);
    learnOut = l;
    bg(applyDelta(env, brand, modelName, fault, l.fp, d));
  }

  if (intent.thanksOnly) {
    return { answer: S.thanksReply + '\n' + S.farewell, ended, learn: learnOut };
  }

  let lastBotText = '';
  for (let i = rawMessages.length - 1; i >= 0; i--) {
    const m = rawMessages[i];
    if (m && m.role !== 'user' && typeof m.text === 'string' && m.text.trim()) { lastBotText = m.text.trim(); break; }
  }

  const prevUserText = userMessages.length >= 2
    ? String(userMessages[userMessages.length - 2].text || '')
    : '';

  const needPrices = intent.priceQuestion;

  const quota = isFirstReply && !owner ? await dailyQuota(env, ip) : null;
  if (quota && quota.blocked) {
    return { error: S.dailyLimit, code: 'limit', retry: false, until: quota.until };
  }

  // ملف الجهاز (بحث مرة واحدة لكل موديل ثم كاش) + الحالات المسجلة بالتوازي
  const profileTask = (async () => {
    const c = await loadProfile(env, brand, modelName);
    if (c.state === 'hit') return c;
    if (c.state === 'miss' && isFirstReply) {
      const p = await researchProfile(env, KEY, startedAt, brand, modelName).catch(() => null);
      return p ? { state: 'hit', text: p.text, year: p.year } : { state: 'neg' };
    }
    return c;
  })().catch((e) => {
    console.log('[profile] error:', e && e.message);
    return { state: 'miss' };
  });
  const [profile, kbEntries] = await Promise.all([profileTask, loadKbEntries(env, brand, modelName, fault).catch(() => [])]);

  const promptInput = {
    brand, modelName, os, fault, desc, isFirstReply, staticInfo,
    profileText: profile.state === 'hit' ? profile.text : '', kbText: buildKbText(kbEntries), lang
  };

  const [diagnosis, prices] = await Promise.all([
    runAgent('techExpert', techExpert, makeCtx({ key: KEY, startedAt, rawMessages, isFirstReply, promptInput })),
    needPrices
      ? runAgent('pricing', pricing, makeCtx({
          key: KEY, startedAt, env, query: { brand, modelName, fault, desc, lastText, lastBotText, prevUserText, convo: buildConvo(rawMessages) }
        }))
      : Promise.resolve(null)
  ]);
  if (diagnosis.status !== STATUS.OK) {
    // سؤال سعر والفني وقع لكن الأسعار جت: نرد بالسعر بدل رسالة الخطأ
    const p = !isFirstReply && prices && prices.status === STATUS.OK ? prices.data : null;
    if (p && !p.noPrice) return { answer: formatPrices(p, S) + (ended ? '\n\n' + S.farewell : ''), ended, learn: learnOut || null };
    return errOut((diagnosis.data && diagnosis.data.code) || 'unknown', lang);
  }

  // لو المدقق وقع، الرد الخام يكمل بدل ما العميل ياخد خطأ
  const edited = await runAgent('editor', editor, makeCtx({
    lang, raw: diagnosis.data.raw, brand, modelName, os, customerText: [desc, ...userMessages.map((m) => String(m.text || ''))].join(' ')
  }));
  const priceRes = prices && prices.status === STATUS.OK ? prices.data : null;

  const final = await runAgent('assembler', assembler, makeCtx({
    S, isFirstReply, ended, needPrices, priceRes, fault, modelName, profile, kbEntries,
    answer: edited.status === STATUS.OK ? edited.data.answer : diagnosis.data.raw
  }));
  if (final.status !== STATUS.OK) return errOut('unknown', lang);

  const { answer, primary } = final.data;
  if (quota) bg(quota.count());
  if (primary) {
    learnOut = { fp: primary.id, o: null, c: false };
    bg(recordShown(env, brand, modelName, fault, primary));
  }
  return { answer, ended, learn: learnOut || null };
}

// ===== بوابة الأبليكيشن =====
// الأبليكيشن (Capacitor) بيكلم نفس الـ API بتاع الموقع من أصل تاني، فمحتاجين CORS + مفتاح.
// ملحوظة: أي مفتاح جوه تطبيق ممكن حد يستخرجه، فالمفتاح هنا فلتر أول مش حماية كاملة؛
// الحماية الحقيقية هي حدود الاستخدام (watchdog) وفحص الأصل وحجم الطلب.
const APP_ORIGINS = ['https://localhost', 'http://localhost', 'capacitor://localhost'];
const APP_MAX_BODY = 8 * 1024 * 1024;

function appCorsHeaders(request) {
  const o = request.headers.get('Origin') || '';
  const h = {
    'Access-Control-Allow-Headers': 'Content-Type, X-App-Key',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
  if (APP_ORIGINS.includes(o)) h['Access-Control-Allow-Origin'] = o;
  return h;
}
function sameSecret(a, b) {
  const x = String(a || ''), y = String(b || '');
  if (!y || x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < y.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
function withCors(res, cors) {
  const out = new Response(res.body, res);
  for (const k of Object.keys(cors)) out.headers.set(k, cors[k]);
  return out;
}
async function appGate(request, env, next) {
  const cors = appCorsHeaders(request);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const origin = request.headers.get('Origin');
  if (origin && !APP_ORIGINS.includes(origin)) return withCors(jsonResponse({ error: 'forbidden', code: 'origin' }, 403), cors);
  if (!String(env.APP_API_KEY || '').trim()) return withCors(jsonResponse({ error: 'app access not configured', code: 'app_off' }, 503), cors);
  if (!sameSecret(request.headers.get('X-App-Key'), String(env.APP_API_KEY).trim())) {
    return withCors(jsonResponse({ error: 'unauthorized', code: 'app_key' }, 401), cors);
  }
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > APP_MAX_BODY) return withCors(jsonResponse({ error: 'too large', code: 'size' }, 413), cors);
  return withCors(await next(), cors);
}

async function routeRequest(request, env, ctx) {
    const url = new URL(request.url);
    const post = (fn) => (request.method !== 'POST' ? jsonResponse({ error: 'Method not allowed' }, 405) : fn());

    // فحص مفتاح صاحب الموقع: /api/owner-check?k=المفتاح  (بيرجّع هل السر متضاف وهل المفتاح مطابق)
    if (url.pathname === '/api/owner-check') {
      return jsonResponse({ configured: !!String(env.OWNER_KEY || env.OWNERCUSTOM_KEY || '').trim(), match: ownerKeyMatches(url.searchParams.get('k'), env) });
    }

    if (url.pathname === '/api/diagnose') {
      return post(async () => {
        const owner = isOwnerRequest(request, env);
        if (!owner && rateLimited(request, 'diagnose')) return tooMany();
        let data = {};
        try { data = await request.json(); } catch (_) { return jsonResponse({ error: 'بيانات غير صحيحة', code: 'bad', retry: false }, 400); }
        let out;
        try {
          out = await runDiagnose(data, env, ctx, request.headers.get('CF-Connecting-IP'), owner);
        } catch (e) {
          console.log('[run] unexpected error:', e && e.message);
          out = errOut('unknown', normLang(data.lang));
        }
        return jsonResponse(out);
      });
    }
    if (url.pathname === '/api/app-ping') return jsonResponse({ ok: true });
    if (url.pathname === '/api/models') return handleModels(env);
    if (url.pathname === '/api/feedback') return post(() => (rateLimited(request, 'feedback') ? tooMany() : handleFeedback(request, env)));
    if (url.pathname === '/api/outcome') return post(() => (rateLimited(request, 'outcome') ? tooMany() : handleOutcome(request, env)));
    if (url.pathname === '/api/transcribe') {
      return post(async () => {
        if (rateLimited(request, 'voice')) return tooMany();
        try { return await handleTranscribe(request, env); }
        catch (e) { console.log('[transcribe] unexpected error:', e && e.message); return jsonResponse(errOut('unknown')); }
      });
    }
    if (url.pathname === '/api/tts') {
      return post(async () => {
        if (rateLimited(request, 'voice')) return tooMany();
        try { return await handleTts(request, env); }
        catch (e) { console.log('[tts] unexpected error:', e && e.message); return jsonResponse({ error: 'tts', code: 'tts' }, 500); }
      });
    }
    if (url.pathname === GOOGLE_VERIFY_PATH) return googleVerify();
    if (url.pathname === '/robots.txt') return robotsTxt(url.origin);
    if (url.pathname === '/sitemap.xml') return sitemapXml(url.origin);
    if (url.pathname === '/' || url.pathname === '/index.html') return withSeoTags(request, env, url.origin);
    return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const preflight = request.method === 'OPTIONS' && APP_ORIGINS.includes(request.headers.get('Origin') || '');
      if (preflight || request.headers.has('X-App-Key')) return appGate(request, env, () => routeRequest(request, env, ctx));
    }
    return routeRequest(request, env, ctx);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runAgent('weeklyAnalyst', weeklyDigest, makeCtx({ env })));
    // الباحث بيشتغل بعد التحديث الأسبوعي (مش معاه) عشان ما نضغطش على حصة Gemini
    ctx.waitUntil(weeklyUpdate(env)
      .catch((e) => console.log('[weekly]', e && e.message))
      .then(() => runAgent('phoneResearcher', researchPopular, makeCtx({ env }))));
  }
};
