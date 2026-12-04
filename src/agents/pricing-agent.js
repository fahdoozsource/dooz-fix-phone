// مصطفى، الأسعار: أسعار القطع والمصنعية (بيشتغل بس لما العميل يسأل عن السعر).
// كاش 24 ساعة في الـ KV: قراءة قبل البحث، وكتابة واحدة بس لما يكون مفيش كاش (عشان حد الكتابات في الخطة المجانية).
import { ok } from '../core/contract.js';
import { lookupPrices } from '../prices.js';
import { hash36, normKey } from '../kb.js';

const PRICE_TTL = 60 * 60 * 24;
const priceKey = (q) => 'price:' + hash36(normKey(q.brand + q.modelName + q.fault));

const pack = (r) => ({ ...r, parts: Array.from(r.parts.entries()) });
const unpack = (r) => ({ ...r, parts: new Map(r.parts) });

export async function pricing(ctx) {
  const kv = ctx.env && ctx.env.FEEDBACK;
  const q = ctx.query;
  const cacheable = kv && q.modelName && q.modelName !== 'غير محدد' && q.fault && q.fault !== 'غير محدد';
  if (cacheable) {
    try {
      const hit = await kv.get(priceKey(q), 'json');
      if (hit && Array.isArray(hit.parts)) return ok('pricing', unpack(hit));
    } catch (_) {}
  }
  const res = await lookupPrices(ctx.key, ctx.startedAt, q);
  if (cacheable && res && !res.noPrice && !res.other && res.parts instanceof Map && (res.parts.size || res.solder)) {
    try { await kv.put(priceKey(q), JSON.stringify(pack(res)), { expirationTtl: PRICE_TTL }); } catch (_) {}
  }
  return ok('pricing', res);
}
