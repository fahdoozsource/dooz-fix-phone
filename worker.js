import { getPhoneInfo } from './src/data/index.js';
import { robotsTxt, sitemapXml, withSeoTags, GOOGLE_VERIFY_PATH, googleVerify } from './src/seo.js';
import { getKnowledge } from './src/data/knowledge.js';
import { getStr, DEFAULT_LANG, normLang } from './src/strings.js';
import { loadKbEntries, buildKbText, recordShown, sanitizeLearn, planOutcome, applyDelta, isProvenEntry, toPublicFix, browseKbFixes } from './src/kb.js';
import { errOut } from './src/gemini.js';
import { firstUserText } from './src/text.js';
import { formatPrices } from './src/prices.js';
import { loadProfile, researchProfile } from './src/profile.js';
import { makeCtx, runAgent, STATUS } from './src/core/contract.js';
import { receptionist } from './src/agents/receptionist.js';
import { techExpert } from './src/agents/tech-expert.js';
import { pricing } from './src/agents/pricing-agent.js';
import { editor } from './src/agents/editor-agent.js';
import { assembler } from './src/agents/assembler.js';
import { handleFeedback, handleOutcome, handleTranscribe, handleTts, jsonResponse, readJsonLimited, bodyError, MAX_JSON_BODY } from './src/api.js';
import { QuotaDO } from './src/quota-do.js';
export { QuotaDO };
import { weeklyUpdate, handleModels } from './src/weekly.js';
import { handleVersion } from './src/version.js';
import { handleZimilChat } from './src/zimil.js';
import { weeklyDigest } from './src/agents/weekly-analyst.js';
import { rateLimited, tooMany, dailyQuota, safeEqual, signSession, verifySession } from './src/agents/watchdog.js';
import { researchPopular } from './src/agents/phone-researcher.js';
import { analyzeCharging, validateAnalysis } from './src/analysis.js';
import { deepAnalyst } from './src/agents/deep-analyst.js';
import { handleShield } from './src/shield/routes.js';
import { shieldDailyResearch, shieldWeeklyDigest } from './src/shield/researcher.js';
import { withSecurityHeaders, screenRequest, auditRequest } from './src/shield/guardian.js';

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

// مفتاح صاحب الموقع: سر OWNERCUSTOM_KEY في Cloudflare هو الوحيد المعتمد، بيعدّي حدود التشخيصات والرسائل والصور
async function ownerKeyMatches(key, cfg) {
  let k = String(key || '').trim();
  try { k = decodeURIComponent(k); } catch (_) {} // العميل بيبعته مشفّر عشان الهيدر يقبل أي حروف
  const s = String(cfg.OWNERCUSTOM_KEY || '').trim();
  if (!s || !k) return false;
  return safeEqual(k, s);
}
function isOwnerRequest(request, cfg) {
  return ownerKeyMatches(request.headers.get('X-Owner-Key'), cfg);
}

// قراءة JSON بحد أقصى للحجم اتنقلت لـ src/api.js (readJsonLimited + bodyError) عشان كل المسارات تستخدمها

async function runDiagnose(data, env, ctx, ip, owner, opts = {}) {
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

  // رسالة نتيجة الفحص المباشر اللي التطبيق بيبعتها تلقائيًا (auto) مبتتحسبش من حد الرسائل (واحدة بس مجانًا)
  const capCount = userCount - Math.min(userMessages.filter((m) => m.auto === true).length, 1);
  if (!owner && capCount > MAX_USER_MESSAGES) {
    return { answer: S.ended + (S.endedHint ? ' ' + S.endedHint : ''), ended: true, learn: learnIn };
  }

  let imageCount = 0;
  for (const m of userMessages) if (m.media && m.media.data) imageCount++;
  if (!owner && imageCount > MAX_IMAGES_PER_SESSION) return { answer: S.imgLimit, ended: false, learn: learnIn };

  const isFirstReply = userCount <= 1;
  const ended = !owner && capCount >= MAX_USER_MESSAGES;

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

  // الحد اليومي: مفيش ثقة في عدد رسايل العميل. الجلسة محتاجة توكن موقّع من السيرفر (اتصدر بعد ما اتحسبت مرة).
  // الأبليكيشن القديم (من غير sess) بيفضل على القاعدة القديمة لحد ما يبعت التوكن.
  const hasSess = !owner && (await verifySession(env, ip, data.sess));
  const needQuota = !owner && !hasSess && (opts.legacyQuota ? isFirstReply : true);
  const quota = needQuota ? await dailyQuota(env, ip) : null;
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
    runAgent('techExpert', techExpert, makeCtx({ key: KEY, startedAt, rawMessages, isFirstReply, promptInput, env })),
    needPrices
      ? runAgent('pricing', pricing, makeCtx({
          key: KEY, startedAt, env, query: { brand, modelName, fault, desc, lastText, lastBotText, prevUserText, convo: buildConvo(rawMessages) }
        }))
      : Promise.resolve(null)
  ]);
  if (diagnosis.status !== STATUS.OK) {
    // سؤال سعر والفني وقع لكن الأسعار جت: نرد بالسعر بدل رسالة الخطأ
    const p = !isFirstReply && prices && prices.status === STATUS.OK ? prices.data : null;
    if (p && !p.noPrice) return { answer: formatPrices(p, S) + (ended ? '\n\n' + S.closing + '\n\n' + S.farewell : ''), ended, learn: learnOut || null };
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
  const sess = owner ? '' : hasSess ? String(data.sess) : await signSession(env, ip);
  return { answer, ended, learn: learnOut || null, sess };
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

/* ===== محوّل الأبليكيشن: نفس عقل الموقع (runDiagnose) بنفس الشكل اللي الأبليكيشن مستنيه ===== */
const appLang = (l) => (String(l || '').toLowerCase().startsWith('en') ? 'en' : 'ar-eg');

function appFirstUserText(dev, lang) {
  const fault = String(dev.fault || dev.faultCategory || '').slice(0, 80);
  const desc = String(dev.faultDescription || '').slice(0, 800);
  return firstUserText(dev.brand, dev.model, fault, desc, lang);
}

function appMessages(dev, history, lang) {
  const msgs = [{ role: 'user', text: appFirstUserText(dev, lang) }];
  for (const m of Array.isArray(history) ? history.slice(-30) : []) {
    if (!m || typeof m.text !== 'string' || !m.text.trim()) continue;
    msgs.push({ role: m.role === 'agent' ? 'bot' : 'user', text: m.text.slice(0, 2000), auto: m.auto === true });
  }
  return msgs;
}

function parseAnswerProblems(answer, S) {
  const out = [];
  let n = 0;
  for (const block of String(answer || '').split(/\n\s*\n/)) {
    const b = block.trim();
    const title = S.problemTitle(n + 1) + ' ';
    if (!b.startsWith(title) && !b.startsWith(S.problemTitle(n + 1))) continue;
    const rest = b.slice(S.problemTitle(n + 1).length).trim();
    const i = rest.indexOf('\n' + S.fixLabel);
    const cause = (i >= 0 ? rest.slice(0, i) : rest).trim();
    const fix = (i >= 0 ? rest.slice(i + 1 + S.fixLabel.length) : '').trim();
    if (!cause && !fix) continue;
    n++;
    out.push({ cause, fix });
    if (n >= 20) break;
  }
  return out;
}

// IP العميل في طلبات الأبليكيشن. مفتاح التطبيق (X-App-Key) موجود جوه الـ APK وأي حد يستخرجه، فـ X-Client-IP مينفعش يتصدّق منه
// (كان بيسمح بتخطي الحد اليومي بـ IP مزوّر). بنصدّقه بس لو معاه X-App-Server-Key مطابق للسر APP_SERVER_KEY (سيرفر وسيط بتاعك).
// الأبليكيشن (APK) بيكلم الـ Worker مباشرة، فبيتحسب بالـ IP الحقيقي من Cloudflare.
async function appClientIp(request, env) {
  const real = request.headers.get('CF-Connecting-IP');
  const fwd = String(request.headers.get('X-Client-IP') || '').trim().slice(0, 64);
  const srv = String(env.APP_SERVER_KEY || '').trim();
  if (fwd && srv && (await safeEqual(request.headers.get('X-App-Server-Key') || '', srv))) return fwd;
  return real;
}

async function appDiagnose(d, env, ctx, ip) {
  const dev = d.device && typeof d.device === 'object' ? d.device : {};
  const lang = appLang(d.language);
  const messages = appMessages(dev, d.history, lang);
  const out = await runDiagnose({
    lang, brand: dev.brand, model: dev.model, fault: String(dev.fault || dev.faultCategory || ''), desc: dev.faultDescription, os: '', messages, learn: d.learn,
    sess: d.sessionId
  }, env, ctx, ip, false, { legacyQuota: !d.sessionId });
  return { out, lang, userCount: messages.filter((m) => m.role === 'user').length };
}

async function handleAppChat(request, env, ctx) {
  let d = {};
  try { d = await readJsonLimited(request); } catch (e) { return bodyError(e); }
  let r;
  try { r = await appDiagnose(d, env, ctx, await appClientIp(request, env)); }
  catch (e) { console.log('[app/chat] error:', e && e.message); return jsonResponse(errOut('unknown', appLang(d.language)), 502); }
  const { out, userCount } = r;
  if (out.error) return jsonResponse({ error: out.error, code: out.code, retry: out.retry }, out.code === 'limit' ? 429 : 502);
  const dev = d.device || {};
  return jsonResponse({
    reply: out.answer,
    quickReplies: [],
    suspectedComponent: String(dev.faultCategory || ''),
    confidence: Math.min(92, 55 + 12 * Math.max(0, userCount - 1)),
    readyForPlan: true,
    matchedFixIds: [],
    ended: !!out.ended,
    sessionId: out.sess || '',
    learn: out.learn || null
  });
}

async function handleAppPlan(request, env, ctx) {
  let d = {};
  try { d = await readJsonLimited(request); } catch (e) { return bodyError(e); }
  const lang = appLang(d.language);
  const S = getStr(lang);
  const dev = d.device || {};
  // أول رد للفني في المحادثة هو اللي فيه كل الأسباب والحلول
  let first = (Array.isArray(d.history) ? d.history : []).find((m) => m && m.role === 'agent' && typeof m.text === 'string' && parseAnswerProblems(m.text, S).length);
  let text = first ? first.text : '';
  if (!text) {
    let r;
    try { r = await appDiagnose({ ...d, history: [] }, env, ctx, await appClientIp(request, env)); }
    catch (e) { return jsonResponse(errOut('unknown', lang), 502); }
    if (r.out.error) return jsonResponse({ error: r.out.error, code: r.out.code }, r.out.code === 'limit' ? 429 : 502);
    text = r.out.answer || '';
  }
  const problems = parseAnswerProblems(text, S);
  if (!problems.length) return jsonResponse({ error: lang === 'en' ? 'Could not build repair steps. Ask the technician a question first.' : 'مقدرتش أجهّز خطوات الإصلاح. اسأل الفني سؤال الأول.', code: 'no_plan' }, 422);
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const steps = problems.slice(0, 8).map((p, i) => ({
    stepNumber: i + 1,
    title: clip(p.cause.replace(/\s+/g, ' '), 90),
    instruction: p.fix,
    toolRequired: '',
    verificationHint: ''
  }));
  return jsonResponse({
    rootCause: problems[0].cause,
    suspectedComponent: String(dev.faultCategory || ''),
    confidence: 70,
    safetyNotice: lang === 'en'
      ? 'Back up your data before any reset or reflash. If the battery is swollen or the phone smells burnt, stop using and charging it and see a technician.'
      : 'اعمل نسخة احتياطية لبياناتك قبل أي إعادة ضبط أو تفليش. لو البطارية منفوخة أو فيه ريحة حريق وقّف الاستخدام والشحن وروح لفني.',
    diagnosticSummary: problems.slice(0, 3).map((p, i) => (i + 1) + '. ' + clip(p.cause.replace(/\s+/g, ' '), 140)).join('\n'),
    groundedFromFixIds: [],
    groundedSourceNote: lang === 'en' ? 'Generated by the DooZ FIX PHONE diagnosis engine.' : 'من محرك تشخيص دوز فيكس فون.',
    steps
  });
}

// التحليل العميق (عائلة الشحن): قياسات الفني + قرايات التطبيق → JSON بسلّم الدليل (حتمي من src/analysis.js).
// النموذج بيصيغ الرسائل بس — ولو خالف سلّم الدليل، الرسائل الحتمية تفضل زي ما هي.
async function handleAppAnalyze(request, env, ctx) {
  let d = {};
  try { d = await readJsonLimited(request); } catch (e) { return bodyError(e); }
  const lang = appLang(d.language);
  if (String(d.family || 'charging') !== 'charging') {
    return jsonResponse({ error: lang === 'en' ? 'Unsupported family for now (charging only)' : 'عائلة غير مدعومة دلوقتي (الشحن بس)', code: 'family' }, 400);
  }
  const measurements = Array.isArray(d.measurements) ? d.measurements.slice(0, 20) : [];
  const analysis = analyzeCharging({
    symptom: d.symptom,
    readings: d.readings && typeof d.readings === 'object' ? d.readings : {},
    measurements
  });
  const v = validateAnalysis(analysis, measurements);
  if (!v.ok) return jsonResponse({ error: 'analysis_failed', code: 'analysis', errors: v.errors }, 500);
  const out = { ok: true, ...analysis };
  if (String(env.GEMINI_API_KEY || '').trim()) {
    try {
      const r = await deepAnalyst({
        key: env.GEMINI_API_KEY, startedAt: Date.now(), analysis,
        device: d.device, conversation: d.conversation, lang
      });
      if (r.status === STATUS.OK && r.data && r.data.messages) {
        out.customer_message_ar = r.data.messages.customer_message_ar;
        out.customer_message_en = r.data.messages.customer_message_en;
        out.technician_note = r.data.messages.technician_note;
      }
    } catch (e) { console.log('[app/analyze] polish skipped:', e && e.message); }
  }
  return jsonResponse(out);
}

async function routeRequest(request, env, ctx) {
    const url = new URL(request.url);
    const post = (fn) => (request.method !== 'POST' ? jsonResponse({ error: 'Method not allowed' }, 405) : fn());

    // فحص مفتاح صاحب الموقع: المفتاح في الهيدر X-Owner-Key بس (مش في الرابط)، ومحدود بالمعدّل، ومش بيكشف هل السر متضاف
    if (url.pathname === '/api/owner-check') {
      if (rateLimited(request, 'ownercheck')) return tooMany();
      return jsonResponse({ match: await isOwnerRequest(request, env) });
    }

    if (url.pathname === '/api/diagnose') {
      return post(async () => {
        const owner = await isOwnerRequest(request, env);
        if (!owner && rateLimited(request, 'diagnose')) return tooMany();
        let data = {};
        try { data = await readJsonLimited(request); } catch (e) { return bodyError(e, { error: 'بيانات غير صحيحة', code: 'bad', retry: false }); }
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
    if (url.pathname === '/api/app/fixes') {
      // ذاكرة الإصلاحات المجرّبة من العقل (KV kb): تصفح عام أو لجهاز بعينه — العقل هو المصدر الوحيد للداتا
      if (!request.headers.has('X-App-Key')) return jsonResponse({ error: 'unauthorized', code: 'app_key' }, 401);
      const q = url.searchParams;
      const brand = String(q.get('brand') || '').trim().slice(0, 80);
      const model = String(q.get('model') || '').trim().slice(0, 100);
      const fault = String(q.get('fault') || '').trim().slice(0, 120);
      if (!brand || !model) return jsonResponse({ fixes: await browseKbFixes(env) });
      const entries = await loadKbEntries(env, brand, model, fault).catch(() => []);
      const fixes = entries.filter(isProvenEntry)
        .map((e) => toPublicFix(e, brand, model, fault))
        .sort((a, b) => b.resolvedCount - a.resolvedCount)
        .slice(0, 20);
      return jsonResponse({ fixes });
    }
    if (url.pathname === '/api/app/chat' || url.pathname === '/api/app/plan') {
      // مسارات الأبليكيشن بس: لازم X-App-Key (appGate بيتحقق منه قبل ما نوصل هنا)
      if (!request.headers.has('X-App-Key')) return jsonResponse({ error: 'unauthorized', code: 'app_key' }, 401);
      return post(() => (url.pathname === '/api/app/chat' ? handleAppChat(request, env, ctx) : handleAppPlan(request, env, ctx)));
    }
    if (url.pathname === '/api/app/analyze') {
      // التحليل العميق (بروتوكول الفني): قياسات + قرايات → تحليل بسلّم الدليل
      if (!request.headers.has('X-App-Key')) return jsonResponse({ error: 'unauthorized', code: 'app_key' }, 401);
      return post(() => (rateLimited(request, 'analyze') ? tooMany() : handleAppAnalyze(request, env, ctx)));
    }
    if (url.pathname === '/api/models') return handleModels(env);
    // نقطة التحديثات الموحدة: الأبلكيشن + الشيلد + مايند سمارت بيستجوها دوريًا (GET عام خفيف)
    if (url.pathname === '/api/version') return handleVersion(env);
    // دردشة Zimil للزوار — تمرير للسيرفر السري (ZIMIL_GUEST_URL في البيئة بس)
    if (url.pathname === '/api/zimil-chat') return post(() => handleZimilChat(request, env));
    // ── Dooz Shield: صفحة الحماية + مسارات الفحص (جديدة بالكامل، الحدود القائمة ما اتلمستش) ──
    if (url.pathname.startsWith('/api/shield/')) {
      if (url.pathname === '/api/shield/research') {
        // تشغيل الباحث الآن — لصاحب الموقع بس (زي نمط /api/seo/report)
        if (!isOwnerRequest(request, env)) return jsonResponse({ error: 'unauthorized', code: 'owner' }, 401);
        try { return jsonResponse(await shieldDailyResearch(env)); }
        catch (e) { console.log('[shield] research failed:', e && e.message); return jsonResponse({ ok: false, reason: 'research_failed' }, 503); }
      }
      // مراجعة سجل الرصد الكامل — لصاحب الموقع بس
      if (url.pathname === '/api/shield/audit' && !isOwnerRequest(request, env)) return jsonResponse({ error: 'unauthorized', code: 'owner' }, 401);
      return handleShield(request, env, ctx, url);
    }
    if (url.pathname === '/api/seo/report') {
      // تقرير وكيل السيو وتشغّيله الآن — لصاحب الموقع بس (مفتاح الهيدر X-Owner-Key)
      // معزول ديناميكيًا: أي عطل في وكيل السيو ما يوقعش الموقع
      if (!isOwnerRequest(request, env)) return jsonResponse({ error: 'unauthorized', code: 'owner' }, 401);
      try {
        const { weeklySeoRun } = await import('./src/agents/seo-agent.js');
        return jsonResponse(await weeklySeoRun(env));
      } catch (e) {
        console.log('[seo-report] agent unavailable:', e && e.message);
        return jsonResponse({ ok: false, reason: 'agent_unavailable' }, 503);
      }
    }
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
    // صفحة الشيلد (الصفحة التانية داخل الموقع) — بوابة الحماية والكشف
    if (url.pathname === '/shield' || url.pathname === '/shield/') {
      return env.ASSETS.fetch(new Request(new URL('/shield/index.html', url.origin)));
    }
    if (url.pathname === '/' || url.pathname === '/index.html') return withSeoTags(request, env, url.origin);
    return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // حارس الموقع: رصد محاولات الهجوم في الرابط والـUA قبل أي معالجة (الرصد إجباري، والحجب للحالات القاطعة)
    const screen = screenRequest(request, '');
    if (screen.blocked) {
      ctx.waitUntil(auditRequest(request, env, { blocked: true, findings: screen.findings.map((f) => f.key) }));
      return withSecurityHeaders(jsonResponse({ error: 'forbidden', code: 'blocked' }, 403), url.pathname);
    }
    let res;
    if (url.pathname.startsWith('/api/')) {
      const preflight = request.method === 'OPTIONS' && APP_ORIGINS.includes(request.headers.get('Origin') || '');
      if (preflight || request.headers.has('X-App-Key')) res = await appGate(request, env, () => routeRequest(request, env, ctx));
      else res = await routeRequest(request, env, ctx);
    } else {
      res = await routeRequest(request, env, ctx);
    }
    return withSecurityHeaders(res, url.pathname);
  },
  async scheduled(event, env, ctx) {
    // cron واحد يومي (0 2:00 UTC) — الحساب عليه مشاريع تانية والحد لكل الحساب، فمفيش cron زيادة:
    // - كل يوم: باحث الشيلد + التدقيق الذادي (دورة الحماية والتحديث)
    // - الاثنين بس: سلسلة التحديث الأسبوعي كما هي بالظبط (نفس الإيقاع الأسبوعي — اتنقلت من 3 لـ2 صباحًا)
    ctx.waitUntil(shieldDailyResearch(env).catch((e) => console.log('[shield-daily]', e && e.message)));
    if (new Date().getUTCDay() === 1) {
      ctx.waitUntil(runAgent('weeklyAnalyst', weeklyDigest, makeCtx({ env })));
      // الباحث بيشتغل بعد التحديث الأسبوعي (مش معاه) عشان ما نضغطش على حصة Gemini
      ctx.waitUntil(weeklyUpdate(env)
        .catch((e) => console.log('[weekly]', e && e.message))
        .then(() => runAgent('phoneResearcher', researchPopular, makeCtx({ env }))));
      // ملخص الحماية الأسبوعي (تقرير الحارس والباحث)
      ctx.waitUntil(shieldWeeklyDigest(env).catch((e) => console.log('[shield-weekly]', e && e.message)));
    }
  }
};
