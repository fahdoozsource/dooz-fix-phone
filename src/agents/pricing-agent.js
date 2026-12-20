// مصطفى، الأسعار: أسعار القطع والمصنعية (بيشتغل بس لما العميل يسأل عن السعر).
// كاش مشترك لكل العملاء 12 ساعة: نفس القطعة + نفس الموديل = سعر جاهز من غير بحث جديد
// (توفير توكنز والاستضافة المجانية — الطلب صاحب الموقع 2026-12-20).
import { ok } from '../core/contract.js';
import { lookupPrices, pickPart } from '../prices.js';

const PRICE_TTL = 60 * 60 * 12; // 12 ساعة
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
const normAr = (s) => norm(s).replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^ال/, '');

// مفتاح الكاش: الموديل + القطعة اللي نصح بها الفني (وإلا العيب) — من غير نص سؤال العميل
// عشان عميل تاني يسأل عن نفس القطعة لنفس الموديل يلاقي السعر جاهز
export function priceCacheKey(q) {
  const part = pickPart([q.lastBotText, q.lastText, q.fault, q.desc]);
  return JSON.stringify([normAr(q.brand), normAr(q.modelName), normAr(part || q.fault)]);
}

// تحقق قراءة: لو المفتاح اسم قطعة، الأسماء المخزنة لازم تطابقها — وإلا نعتبرها cache miss
export function cachedMatches(part, res) {
  if (!part || !res || !Array.isArray(res.parts)) return true;
  const p = normAr(part);
  return res.parts.some(([name]) => {
    const n = normAr(name);
    return n && p && (n.includes(p) || p.includes(n));
  });
}

const pack = (r) => ({ ...r, parts: Array.from(r.parts.entries()) });
const unpack = (r) => ({ ...r, parts: new Map(r.parts) });

export async function pricing(ctx) {
  const kv = ctx.env && ctx.env.FEEDBACK;
  const q = ctx.query;
  const cacheable = kv && q.modelName && q.modelName !== 'غير محدد';
  const key = cacheable ? 'price:' + (await hashKey(priceCacheKey(q))) : '';
  const part = pickPart([q.lastBotText, q.lastText, q.fault, q.desc]);
  if (cacheable) {
    try {
      const hit = await kv.get(key, 'json');
      if (hit && Array.isArray(hit.parts) && cachedMatches(part, hit)) return ok('pricing', unpack(hit));
    } catch (_) {}
  }
  const res = await lookupPrices(ctx.key, ctx.startedAt, q, ctx.env);
  if (cacheable && res && !res.noPrice && !res.other && res.parts instanceof Map && (res.parts.size || res.solder || res.soft || res.self)) {
    try { await kv.put(key, JSON.stringify(pack(res)), { expirationTtl: PRICE_TTL }); } catch (_) {}
  }
  return ok('pricing', res);
}

async function hashKey(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}
