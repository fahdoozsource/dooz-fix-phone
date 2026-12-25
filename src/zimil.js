// دردشة Zimil للزوار: واجهة خفيفة على الموقع بتمرر الرسائل لسيرفر Zimil السري.
// الأمان: الرابط في متغير البيئة ZIMIL_GUEST_URL بس (ممنوع في كود المتصفح) + حد 600 حرف
// + كاش مؤقت للأسئلة المتكررة + رسائل عربية لطيفة عند 429 أو النوم أو الانقطاع.
import { jsonResponse, readJsonLimited, bodyError } from './api.js';
import { rateLimited, tooMany } from './agents/watchdog.js';

const MAX_LEN = 600;
const CACHE_TTL = 10 * 60 * 1000; // كاش 10 دقائق للسؤال المتكرر
const CACHE_MAX = 200;
// الكاش كائن عادي في الذاكرة — مفيش timers ولا side-effects وقت الإقلاع (درس بناء Workers Builds)
const CACHE = new Map();

function pickReply(json) {
  if (!json || typeof json !== 'object') return '';
  for (const k of ['reply', 'response', 'text', 'message', 'answer']) {
    if (typeof json[k] === 'string' && json[k].trim()) return json[k].trim().slice(0, 4000);
  }
  return '';
}

export async function handleZimilChat(request, env) {
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
  if (rateLimited(request, 'zimil')) return tooMany();

  let data = {};
  try { data = await readJsonLimited(request); } catch (e) { return bodyError(e, { error: 'بيانات غير صحيحة', code: 'bad', retry: false }); }

  const message = String(data.message || '').trim();
  if (!message) return jsonResponse({ error: 'اكتب سؤالك الأول 😊', code: 'empty', retry: false }, 400);
  if (message.length > MAX_LEN) {
    return jsonResponse({ error: 'الرسالة أطول من 600 حرف — اختصرها شوية 🙏', code: 'too_long', retry: false }, 400);
  }

  const key = message.toLowerCase();
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    return jsonResponse({ reply: hit.reply, cached: true });
  }

  const url = String(env.ZIMIL_GUEST_URL || '').trim();
  if (!url || !/^https:\/\//i.test(url)) {
    return jsonResponse({ error: 'الخدمة نايمة دلوقتي — جرّب بعد شوية 😴', code: 'down', retry: true }, 503);
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
      signal: AbortSignal.timeout(25000)
    });
    if (res.status === 429) {
      return jsonResponse({ error: 'الحد المؤقت للزوار — استنى شوية وجرّب تاني 🙏', code: 'rate', retry: true }, 429);
    }
    if (!res.ok) {
      return jsonResponse({ error: 'الخدمة نايمة دلوقتي — جرّب بعد شوية 😴', code: 'down', retry: true }, 503);
    }
    const reply = pickReply(await res.json().catch(() => null));
    if (!reply) {
      return jsonResponse({ error: 'الخدمة نايمة دلوقتي — جرّب بعد شوية 😴', code: 'down', retry: true }, 503);
    }
    CACHE.set(key, { at: Date.now(), reply });
    if (CACHE.size > CACHE_MAX) {
      // امسح الأقدم ببساطة (Map بتحافظ على ترتيب الإدخال)
      CACHE.delete(CACHE.keys().next().value);
    }
    return jsonResponse({ reply, cached: false });
  } catch (_) {
    return jsonResponse({ error: 'حصلت مشكلة في الاتصال. حاول تاني.', code: 'net', retry: true }, 502);
  }
}
