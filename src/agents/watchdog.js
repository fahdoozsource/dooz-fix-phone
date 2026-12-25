// عم صبري، الأمن.
import { jsonResponse } from '../api.js';

// حد الاستخدام لكل زائر (بالـ IP) في ذاكرة الـ Worker: من غير أي كتابات KV. مش دقيق 100% (بيتصفّر لما الـ Worker يتبدّل) بس بيوقف الاستهلاك الزايد.
const RATE = {
  diagnose: { max: 40, windowMs: 60 * 60 * 1000 },
  voice: { max: 30, windowMs: 60 * 60 * 1000 },
  feedback: { max: 10, windowMs: 60 * 60 * 1000 },
  outcome: { max: 20, windowMs: 60 * 60 * 1000 },
  ownercheck: { max: 10, windowMs: 60 * 60 * 1000 },
  // مسار جديد (التحليل العميق) — الحدود القديمة كلها زي ما هي ملامستهاش
  analyze: { max: 20, windowMs: 60 * 60 * 1000 },
  // مسارات الشيلد (جديدة) — بوابتان مستقلتان، والحدود القديمة ما اتلمستش
  shieldScan: { max: 20, windowMs: 60 * 60 * 1000 },
  shieldProbe: { max: 10, windowMs: 60 * 60 * 1000 },
  // دردشة Zimil للزوار (إضافة جديدة) — البوابة الوحيدة للمحادثة، والباقي زي ما هو
  zimil: { max: 20, windowMs: 60 * 60 * 1000 }
};
const hits = new Map();
let lastSweep = 0;

export function rateLimited(request, bucket) {
  const now = Date.now();
  if (now - lastSweep > 10 * 60 * 1000) {
    lastSweep = now;
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    if (hits.size > 5000) hits.clear();
  }
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const cfg = RATE[bucket];
  const key = bucket + ':' + ip;
  let h = hits.get(key);
  if (!h || h.reset <= now) { h = { n: 0, reset: now + cfg.windowMs }; hits.set(key, h); }
  h.n++;
  return h.n > cfg.max;
}

// حد يومي أوسع للتشخيصات الجديدة بالـ IP (المتصفح حدّه 4، والـ IP ممكن يشاركه ناس كتير).
// بيتخزن بصمة مشفرة للـ IP لمدة 24 ساعة. لو التخزين وقع، العميل بيعدّي.
// الأولوية للـ Durable Object (عدّاد ذري ما يضيعش مع الطلبات المتزامنة)، وإلا KV القديم.
export const IP_DAILY = 12;
const DAY = 24 * 60 * 60 * 1000;

async function quotaKey(env, ip) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + (env.GEMINI_API_KEY || '')));
  return 'day:' + Array.from(new Uint8Array(buf).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function dailyQuota(env, ip) {
  const open = { blocked: false, count: async () => {} };
  if (!ip) return open;

  // العدّاد الذري في Durable Object (لو الـ binding متضاف في wrangler)
  if (env.QUOTA) {
    try {
      const stub = env.QUOTA.get(env.QUOTA.idFromName(await quotaKey(env, ip)));
      const st = await (await stub.fetch('http://quota/status')).json();
      if (st.blocked) return { blocked: true, until: st.until };
      return {
        blocked: false,
        count: async () => {
          try { await stub.fetch('http://quota/hit', { method: 'POST' }); }
          catch (e) { console.log('[watchdog] quota-do:', e && e.message); }
        }
      };
    } catch (e) {
      console.log('[watchdog] quota-do fallback:', e && e.message); // نكمل على KV
    }
  }

  if (!env.FEEDBACK) return open;
  try {
    const key = await quotaKey(env, ip);
    const now = Date.now();
    let v = await env.FEEDBACK.get(key, 'json');
    if (!v || !(v.until > now)) v = { n: 0, until: now + DAY };
    if (v.n >= IP_DAILY) return { blocked: true, until: v.until };
    return {
      blocked: false,
      count: async () => {
        try {
          await env.FEEDBACK.put(key, JSON.stringify({ n: v.n + 1, until: v.until }),
            { expirationTtl: Math.max(60, Math.ceil((v.until - now) / 1000)) });
        } catch (e) { console.log('[watchdog] kv:', e && e.message); }
      }
    };
  } catch (e) {
    console.log('[watchdog] quota:', e && e.message);
    return open;
  }
}

export const tooMany = () => jsonResponse({ error: 'استخدمت الخدمة كتير في وقت قصير. استنى شوية وجرّب تاني.', code: 'rate', retry: false }, 429);

// ===== مقارنة آمنة من توقيت الهجمات الزمنية (Web Crypto): بنقارن HMAC للقيمتين بمفتاح عشوائي مش القيمتين نفسهم =====
const enc = new TextEncoder();
export async function safeEqual(a, b) {
  const key = await crypto.subtle.importKey('raw', crypto.getRandomValues(new Uint8Array(32)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(String(a)));
  return crypto.subtle.verify('HMAC', key, sig, enc.encode(String(b)));
}

// ===== توكن جلسة موقّع: بيثبت إن الجلسة دي عدّت الحد اليومي قبل كده (مفيش ثقة في اللي العميل بيقوله عن عدد رسايله) =====
// الشكل: <انتهاء بالمللي ثانية>.<توقيع HMAC-SHA256 هيكس> مربوط بالـ IP. مفيش تخزين ولا كتابة KV.
// السر المخصص SESSION_SECRET هو المعتمد (متفصل عن مفتاح الـ API)، ولو ناقص بيترجع لمفتاح Gemini للتوافق.
export const SESSION_TTL_MS = 3 * 60 * 60 * 1000;
async function sessKey(cfg) {
  const secret = String(cfg.SESSION_SECRET || cfg.GEMINI_API_KEY || '');
  if (!secret) return null;
  return crypto.subtle.importKey('raw', enc.encode('dfp-sess|' + secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (h) => (/^[0-9a-f]{64}$/.test(h) ? Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16)) : null);

export async function signSession(cfg, ip, ttlMs = SESSION_TTL_MS) {
  const key = await sessKey(cfg);
  if (!key) return '';
  const exp = Date.now() + ttlMs;
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(exp + '|' + (ip || '')));
  return exp + '.' + hex(sig);
}

export async function verifySession(cfg, ip, token) {
  try {
    const m = /^(\d{10,14})\.([0-9a-f]{64})$/.exec(String(token || ''));
    if (!m || Number(m[1]) < Date.now()) return false;
    const key = await sessKey(cfg);
    const sig = unhex(m[2]);
    if (!key || !sig) return false;
    return await crypto.subtle.verify('HMAC', key, sig, enc.encode(m[1] + '|' + (ip || '')));
  } catch (_) { return false; }
}
