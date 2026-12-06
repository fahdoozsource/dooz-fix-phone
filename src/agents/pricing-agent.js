// مصطفى، الأسعار: أسعار القطع والمصنعية (بيشتغل بس لما العميل يسأل عن السعر).
// كاش 24 ساعة في الـ KV: قراءة قبل البحث، وكتابة واحدة بس لما يكون مفيش كاش (عشان حد الكتابات في الخطة المجانية).
import { ok } from '../core/contract.js';
import { lookupPrices } from '../prices.js';

const PRICE_TTL = 60 * 60 * 24;
// المفتاح لازم يشمل سؤال العميل وسياقه، عشان سعر الشاشة ما يترجعش لحد بيسأل عن البطارية
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
async function priceKey(q) {
  const text = JSON.stringify([q.brand, q.modelName, q.fault, q.desc, q.lastText, q.prevUserText, q.lastBotText].map(norm));
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return 'price:' + Array.from(new Uint8Array(buf).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

const pack = (r) => ({ ...r, parts: Array.from(r.parts.entries()) });
const unpack = (r) => ({ ...r, parts: new Map(r.parts) });

export async function pricing(ctx) {
  const kv = ctx.env && ctx.env.FEEDBACK;
  const q = ctx.query;
  const cacheable = kv && q.modelName && q.modelName !== 'غير محدد' && q.fault && q.fault !== 'غير محدد';
  const key = cacheable ? await priceKey(q) : '';
  if (cacheable) {
    try {
      const hit = await kv.get(key, 'json');
      if (hit && Array.isArray(hit.parts)) return ok('pricing', unpack(hit));
    } catch (_) {}
  }
  const res = await lookupPrices(ctx.key, ctx.startedAt, q, ctx.env);
  if (cacheable && res && !res.noPrice && !res.other && res.parts instanceof Map && (res.parts.size || res.solder || res.soft || res.self)) {
    try { await kv.put(key, JSON.stringify(pack(res)), { expirationTtl: PRICE_TTL }); } catch (_) {}
  }
  return ok('pricing', res);
}
