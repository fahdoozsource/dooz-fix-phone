// عم صبري، الأمن.
import { jsonResponse } from '../api.js';

// حد الاستخدام لكل زائر (بالـ IP) في ذاكرة الـ Worker: من غير أي كتابات KV. مش دقيق 100% (بيتصفّر لما الـ Worker يتبدّل) بس بيوقف الاستهلاك الزايد.
const RATE = {
  diagnose: { max: 40, windowMs: 60 * 60 * 1000 },
  voice: { max: 30, windowMs: 60 * 60 * 1000 },
  feedback: { max: 10, windowMs: 60 * 60 * 1000 },
  outcome: { max: 20, windowMs: 60 * 60 * 1000 }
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
export const IP_DAILY = 12;
const DAY = 24 * 60 * 60 * 1000;

export async function dailyQuota(env, ip) {
  const open = { blocked: false, count: async () => {} };
  if (!env.FEEDBACK || !ip) return open;
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + (env.GEMINI_API_KEY || '')));
    const key = 'day:' + Array.from(new Uint8Array(buf).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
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
