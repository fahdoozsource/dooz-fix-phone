import { getPhoneInfo } from './netlify/functions/phone-data/index.js';
import { getStr, DEFAULT_LANG } from './src/strings.js';
import {
  cleanAnswer, isPriceQuestion, isThanksOnly, detectSignal, parseTagged,
  buildFaultBody, buildFeatureBody, primaryFromParsed
} from './src/text.js';
import {
  hash36, normKey, loadKbEntries, buildKbText, findProven, recordShown,
  sanitizeLearn, planOutcome, applyDelta
} from './src/kb.js';
import { callGemini, extractAnswer, errOut, MODELS, FAST_MODELS, MAIN_TIMEOUT_MS } from './src/gemini.js';
import { buildSystemPrompt, OTHER_DEVICE_REPLY } from './src/prompt.js';
import { lookupPrices, formatPrices } from './src/prices.js';
import { loadProfile, researchProfile, maybeInWarranty } from './src/profile.js';
import { handleFeedback, handleOutcome, handleTranscribe, handleTts, jsonResponse, sanitizeBase64 } from './src/api.js';
import { weeklyUpdate, handleModels } from './src/weekly.js';

const MAX_USER_MESSAGES = 6;
const MAX_IMAGES_PER_SESSION = 5;
const MAX_TEXT_LENGTH = 2000;

async function runDiagnose(data, env, ctx) {
  const lang = String(data.lang || DEFAULT_LANG);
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

  const rawMessages = Array.isArray(data.messages) ? data.messages : [];
  const userMessages = rawMessages.filter((m) => m && m.role === 'user');
  const userCount = userMessages.length;

  if (userCount > MAX_USER_MESSAGES) {
    return { answer: S.ended + '\n' + S.farewell, ended: true, learn: learnIn };
  }

  let imageCount = 0;
  for (const m of userMessages) if (m.media && m.media.data) imageCount++;
  if (imageCount > MAX_IMAGES_PER_SESSION) return { answer: S.imgLimit, ended: false, learn: learnIn };

  const isFirstReply = userCount <= 1;
  const ended = userCount >= MAX_USER_MESSAGES;

  const lastUser = userMessages[userMessages.length - 1];
  const lastHasImage = !!(lastUser && lastUser.media && lastUser.media.data);
  const lastText = String((lastUser && lastUser.text) || '');

  let learnOut = learnIn;
  if (!isFirstReply && learnIn) {
    const sig = !lastHasImage && isThanksOnly(lastText) ? 'solved' : detectSignal(lastText);
    if (sig) {
      const { l, d } = planOutcome(learnIn, sig);
      learnOut = l;
      bg(applyDelta(env, brand, modelName, fault, l.fp, d));
    }
  }

  if (!isFirstReply && !lastHasImage && isThanksOnly(lastText)) {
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

  const needPrices = isPriceQuestion(lastText);

  // ملف الجهاز (بحث مرة واحدة لكل موديل ثم كاش) + الحالات المسجلة بالتوازي
  const profileTask = (async () => {
    const c = await loadProfile(env, brand, modelName);
    if (c.state === 'hit') return c;
    if (c.state === 'miss' && isFirstReply) {
      const p = await researchProfile(env, KEY, startedAt, brand, modelName).catch(() => null);
      return p ? { state: 'hit', text: p.text, year: p.year } : { state: 'neg' };
    }
    return c;
  })();
  const [profile, kbEntries] = await Promise.all([profileTask, loadKbEntries(env, brand, modelName, fault)]);

  const kbText = buildKbText(kbEntries);
  const system = buildSystemPrompt({
    brand, modelName, os, fault, desc, isFirstReply, staticInfo,
    profileText: profile.state === 'hit' ? profile.text : '', kbText
  });

  const history = rawMessages.map((m) => {
    const parts = [];
    const text = typeof m.text === 'string' ? m.text.slice(0, MAX_TEXT_LENGTH).trim() : '';
    if (text) parts.push({ text });
    const base64Data = m.media && m.media.data ? sanitizeBase64(m.media.data) : '';
    if (base64Data) {
      const mimeType =
        m.media && typeof m.media.mimeType === 'string' && m.media.mimeType.startsWith('image/') ? m.media.mimeType : 'image/jpeg';
      parts.push({ inlineData: { mimeType, data: base64Data } });
    }
    if (parts.length === 0) parts.push({ text: ' ' });
    return { role: m.role === 'user' ? 'user' : 'model', parts };
  });

  const body = { systemInstruction: { parts: [{ text: system }] }, contents: history };

  // بند 9: الرد الأول بيشيل حد الكلمات، فرفعنا maxTokens والمهلة
  const mainOpts = isFirstReply
  ? { models: MODELS, timeoutMs: MAIN_TIMEOUT_MS, maxTokens: 4500, temperature: 0.2 }
  : { models: FAST_MODELS, timeoutMs: 20000, maxTokens: 700, temperature: 0.2 };
  
  const pricePromise = needPrices
  ? lookupPrices(KEY, startedAt, { brand, modelName, fault, desc, lastText, lastBotText, prevUserText }).catch((e) => {
      console.log('[prices] exception:', e && e.message);
      return null;
    })
  : Promise.resolve(null);

  const [result, priceRes] = await Promise.all([callGemini(KEY, body, startedAt, mainOpts), pricePromise]);
  if (!result.ok) return errOut(result.code, lang);

  let answer = cleanAnswer(extractAnswer(result.json), brand, modelName, os);
  if (!answer) answer = S.noAnswer;

  // لو الموديل رد بجملة "جهاز تاني": نرجّع الجملة الثابتة بس، من غير أسعار ولا إضافات
  if (!isFirstReply && answer.includes('اختيار جهاز تاني')) {
    return { answer: OTHER_DEVICE_REPLY, ended, learn: learnOut || null };
  }

  const priceBlock = needPrices ? (priceRes ? formatPrices(priceRes, S) : S.priceFail) : '';

  if (isFirstReply) {
    const parsed = parseTagged(answer);
    const isFeature = /^ميزة أو إعداد/.test(fault) || parsed.kind === 'feature';
    const blocks = [S.welcome];

    if (isFeature) {
      blocks.push(buildFeatureBody(parsed) || answer);
      if (priceBlock) blocks.push(priceBlock);
    } else {
      blocks.push(S.intro);
      const proven = findProven(kbEntries);
      if (proven) blocks.push(S.proven(modelName, proven.n, proven.solution, proven.fromCustomer));
      if (parsed.warranty && profile.state === 'hit' && maybeInWarranty(profile.year)) blocks.push(S.warranty(profile.year));
      blocks.push(buildFaultBody(parsed, S) || answer);
      if (parsed.question) blocks.push(parsed.question.trim());
      if (priceBlock) blocks.push(priceBlock);
      blocks.push(S.outro);

      const primary = primaryFromParsed(parsed, hash36, normKey);
      if (primary) {
        learnOut = { fp: primary.id, o: null, c: false };
        bg(recordShown(env, brand, modelName, fault, primary));
      }
    }
    answer = blocks.join('\n\n');
  } else if (priceBlock) {
    answer = answer + '\n\n' + priceBlock;
  }

  if (ended) answer = answer + '\n\n' + S.farewell;
  return { answer, ended, learn: learnOut || null };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const post = (fn) => (request.method !== 'POST' ? jsonResponse({ error: 'Method not allowed' }, 405) : fn());

    if (url.pathname === '/api/diagnose') {
      return post(async () => {
        let data = {};
        try { data = await request.json(); } catch (_) { return jsonResponse({ error: 'بيانات غير صحيحة', code: 'bad', retry: false }, 400); }
        let out;
        try {
          out = await runDiagnose(data, env, ctx);
        } catch (e) {
          console.log('[run] unexpected error:', e && e.message);
          out = errOut('unknown', data.lang);
        }
        return jsonResponse(out);
      });
    }
    if (url.pathname === '/api/models') return handleModels(env);
    if (url.pathname === '/api/feedback') return post(() => handleFeedback(request, env));
    if (url.pathname === '/api/outcome') return post(() => handleOutcome(request, env));
    if (url.pathname === '/api/transcribe') {
      return post(async () => {
        try { return await handleTranscribe(request, env); }
        catch (e) { console.log('[transcribe] unexpected error:', e && e.message); return jsonResponse(errOut('unknown')); }
      });
    }
    if (url.pathname === '/api/tts') {
      return post(async () => {
        try { return await handleTts(request, env); }
        catch (e) { console.log('[tts] unexpected error:', e && e.message); return jsonResponse({ error: 'tts', code: 'tts' }, 500); }
      });
    }
    return env.ASSETS.fetch(request);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(weeklyUpdate(env));
  }
};
