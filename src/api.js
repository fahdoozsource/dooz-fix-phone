// باقي الـ API: الاقتراحات، نتيجة الحالة، تحويل الصوت لنص، والنص لصوت (بند 4).
import { callGemini, extractAnswer, errOut, MODELS } from './gemini.js';
import { applyDelta, attachSolution, planOutcome, sanitizeLearn, KV_TTL } from './kb.js';
import { fixText } from './text.js';

const MAX_TEXT_LENGTH = 2000;
const ALLOWED_FEEDBACK_TYPES = new Set(['suggestion', 'missing-model', 'unsolved']);

export const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

export function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

export function sanitizeBase64(data) {
  if (typeof data !== 'string') return '';
  const cleaned = data.includes(',') ? data.split(',')[1] : data;
  return cleaned.trim();
}

// قراءة JSON بحد أقصى للحجم (بيقطع القراءة نفسها، مش بس Content-Length اللي ممكن يتزوّر)
export const MAX_JSON_BODY = 8 * 1024 * 1024;
export async function readJsonLimited(request, max = MAX_JSON_BODY) {
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > max) throw Object.assign(new Error('too large'), { code: 'size' });
  if (!request.body) return {};
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { try { await reader.cancel(); } catch (_) {} throw Object.assign(new Error('too large'), { code: 'size' }); }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { all.set(c, off); off += c.byteLength; }
  return JSON.parse(new TextDecoder().decode(all));
}

// استجابة موحدة لأخطاء الجسم (حجم زايد أو JSON وحش)
export function bodyError(e, fallbackMsg) {
  return e && e.code === 'size'
    ? jsonResponse({ error: 'الطلب كبير أوي', code: 'size', retry: false }, 413)
    : jsonResponse(fallbackMsg || { error: 'bad request', code: 'bad', retry: false }, 400);
}

export async function handleFeedback(request, env) {
  let data = {};
  try { data = await readJsonLimited(request); } catch (e) { return bodyError(e, { error: 'تعذر الإرسال' }); }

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
    const id = type + ':' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    await env.FEEDBACK.put(id, JSON.stringify(entry), { expirationTtl: 60 * 60 * 24 * 365 });
    return jsonResponse({ ok: true });
  } catch (e) {
    console.log('[feedback] kv error:', e && e.message);
    return jsonResponse({ error: 'تعذر الإرسال' }, 500);
  }
}

// الحل اللي العميل كتبه بيتعرض لعملاء تانيين، فبنشيل الأرقام والإيميلات والروابط
function scrub(s) {
  return fixText(
    clip(s, 400)
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')
      .replace(/(https?:\/\/|www\.)\S+/gi, '')
      .replace(/[\d٠-٩][\d٠-٩\s\-]{6,}[\d٠-٩]/g, '')
  ).trim();
}

export async function handleOutcome(request, env) {
  let data = {};
  try { data = await readJsonLimited(request); } catch (e) { return bodyError(e, { ok: false }); }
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

export async function handleTranscribe(request, env) {
  const KEY = env.GEMINI_API_KEY;
  if (!KEY) return jsonResponse(errOut('config'));
  let data = {};
  try { data = await readJsonLimited(request); } catch (e) { return bodyError(e, { error: 'بيانات غير صحيحة', code: 'bad', retry: false }); }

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

/* ===== بند 4: النص لصوت بـ Gemini TTS، بيستقبل lang من دلوقتي ===== */
const TTS_MODELS = ['gemini-3.1-flash-tts-preview'];
const TTS_LANGS = {
  'ar-eg': { code: 'ar-EG', inst: 'اقرأ النص التالي حرفيًا بدون إضافة أو حذف أي كلمة، بلهجة مصرية طبيعية، وبنبرة فني ودود وهادئ وواضح:' },
  'ar': { code: 'ar-EG', inst: 'اقرأ النص التالي حرفيًا بدون إضافة أو حذف أي كلمة، بالعربية الفصحى الواضحة وبنبرة هادئة:' },
  'en': { code: 'en-US', inst: 'Read the following text exactly as written, without adding or dropping any word, in a calm and clear friendly voice:' },
  'zh': { code: 'cmn-CN', inst: '请逐字朗读以下文字，不要增加或省略任何词语，语气平静、清晰、友好：' },
  'ru': { code: 'ru-RU', inst: 'Прочитайте следующий текст дословно, ничего не добавляя и не пропуская, спокойным, ясным и дружелюбным голосом:' }
};

function pcmToWav(pcm, rate) {
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(header), 0);
  out.set(pcm, 44);
  return out;
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function ttsCall(KEY, model, text, code) {
  const speechConfig = { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } };
  if (code) speechConfig.languageCode = code;
  const res = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig }
      }),
      signal: AbortSignal.timeout(40000)
    }
  );
  let json = {};
  try { json = await res.json(); } catch (_) {}
  return { res, json };
}

export async function handleTts(request, env) {
  const KEY = env.GEMINI_API_KEY;
  if (!KEY) return jsonResponse(errOut('config'), 500);
  let data = {};
  try { data = await readJsonLimited(request); } catch (e) { return bodyError(e, { error: 'bad', code: 'bad' }); }

  const L = TTS_LANGS[String(data.lang || 'ar-eg').toLowerCase()] || TTS_LANGS['ar-eg'];
  const text = String(data.text || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 900);
  if (!text) return jsonResponse({ error: 'empty', code: 'empty' }, 400);

  const prompt = L.inst + '\n\n' + text;
  for (const model of TTS_MODELS) {
    try {
      let { res, json } = await ttsCall(KEY, model, prompt, L.code);
      if (res.status === 400) ({ res, json } = await ttsCall(KEY, model, prompt, null)); // لو كود اللغة مش مدعوم
      if (!res.ok) { console.log('[tts] error', res.status, json && json.error && json.error.message); continue; }
      const part = json.candidates && json.candidates[0] && json.candidates[0].content &&
        json.candidates[0].content.parts && json.candidates[0].content.parts.find((p) => p.inlineData && p.inlineData.data);
      if (!part) continue;
      const rate = parseInt((String(part.inlineData.mimeType || '').match(/rate=(\d+)/) || [])[1], 10) || 24000;
      const wav = pcmToWav(b64ToBytes(part.inlineData.data), rate);
      return new Response(wav, { headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' } });
    } catch (e) {
      console.log('[tts] exception:', e && e.message);
    }
  }
  return jsonResponse({ error: 'tts-failed', code: 'tts' }, 502);
    }
  
