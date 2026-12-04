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

export const tooMany = () => jsonResponse({ error: 'استخدمت الخدمة كتير في وقت قصير. استنى شوية وجرّب تاني.', code: 'rate', retry: false }, 429);
