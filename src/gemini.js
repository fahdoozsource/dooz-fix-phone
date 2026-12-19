// الاتصال بـ Gemini: نماذج احتياطية، مهلة كلية، ورسائل أخطاء واضحة.
import { getStr } from "./strings.js"
import { searchContext } from "./firecrawl.js"

export const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
// للتشخيص: الأذكى أولًا (الدقة أهم)، والأخف fallback لو الأذكى مشغول
export const SMART_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
export const FAST_MODELS = ['gemini-3.5-flash-lite'];
export const TOTAL_BUDGET_MS = 90000;
export const MAIN_TIMEOUT_MS = 50000;

export function errOut(code, lang) {
  const E = getStr(lang).err;
  const c = E[code] ? code : 'unknown';
  return { error: E[c], code: c, retry: true };
}

function codeForStatus(status, msg) {
  if (status === 429) return 'busy';
  if (status === 401 || status === 403 || (status === 400 && /api key/i.test(msg || ''))) return 'config';
  return 'upstream';
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function callGemini(KEY, body, startedAt, opts = {}) {
  // بحث Firecrawl بدل google_search: لو opts.fc = { env, queries } ورجّع نتائج، بنحطها في البرومبت ونوقف بحث جيميناي
  let fc = { used: false, sites: [] };
  if (opts.search && opts.fc) {
    const ctx = await searchContext(opts.fc.env, opts.fc.queries, { location: opts.fc.location });
    if (ctx) {
      body = JSON.parse(JSON.stringify(body));
      const part = body.contents && body.contents[0] && body.contents[0].parts && body.contents[0].parts[0];
      if (part && typeof part.text === 'string') {
        part.text = 'نتائج بحث ويب حقيقية الآن (استخدمها كمصدر وحيد للمعلومات المتغيرة، ولا تضف أي رقم أو معلومة غير موجودة فيها):\n' +
          ctx.text + '\n\n' + part.text;
        opts = { ...opts, search: false };
        fc = { used: true, sites: ctx.sites };
      }
    }
  }
  const models = opts.models || MODELS;
  const maxTimeout = opts.timeoutMs || MAIN_TIMEOUT_MS;
  let lastError = 'خطأ غير معروف';
  let lastCode = 'unknown';

  for (const model of models) {
    const remaining = TOTAL_BUDGET_MS - (Date.now() - startedAt);
    if (remaining < 3000) return { ok: false, error: lastError, code: 'timeout' };

    try {
      // المفتاح في الهيدر (مش في الرابط) عشان ما يتسجلش في اللوجات
      const url =
        'https://generativelanguage.googleapis.com/v1beta/models/' +
        encodeURIComponent(model) + ':generateContent';

      let payload = {
        ...body,
        generationConfig: { maxOutputTokens: opts.maxTokens || 1000, temperature: opts.temperature ?? 0.2 }
      };
      if (opts.search) payload = { ...payload, tools: [{ google_search: {} }] };

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(Math.min(remaining - 500, maxTimeout))
      });

      let json = {};
      try { json = await res.json(); } catch (_) { json = {}; }
      if (res.ok) return { ok: true, json, fc };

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

export function extractAnswer(json) {
  const cand = json && json.candidates && json.candidates[0];
  if (!cand || !cand.content || !Array.isArray(cand.content.parts)) return '';
  return cand.content.parts
    .filter((p) => p && !p.thought)
    .map((p) => (typeof p.text === 'string' ? p.text : ''))
    .join('')
    .trim();
}
// rebuild
