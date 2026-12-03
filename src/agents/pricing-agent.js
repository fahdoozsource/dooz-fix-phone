// مصطفى، الأسعار: أسعار القطع والمصنعية (بيشتغل بس لما العميل يسأل عن السعر).
import { ok } from '../core/contract.js';
import { lookupPrices } from '../prices.js';

export async function pricing(ctx) {
  return ok('pricing', await lookupPrices(ctx.key, ctx.startedAt, ctx.query));
}
