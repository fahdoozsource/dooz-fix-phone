// منى، رئيسة التحرير: تركيب الرد النهائي من مخرجات الفني والأسعار.
import { ok } from '../core/contract.js';
import { parseTagged, buildFaultBody, buildFeatureBody, primaryFromParsed } from '../text.js';
import { hash36, normKey, findProven } from '../kb.js';
import { formatPrices } from '../prices.js';
import { maybeInWarranty } from '../profile.js';
import { OTHER_DEVICE_REPLY } from '../prompt.js';

export function assembler(ctx) {
  const { S, isFirstReply, ended, needPrices, priceRes, fault, modelName, profile, kbEntries } = ctx;
  let answer = ctx.answer || S.noAnswer;

  // لو الموديل رد بجملة "جهاز تاني": نرجّع الجملة الثابتة بس، من غير أسعار ولا إضافات
  if (!isFirstReply && answer.includes('اختيار جهاز تاني')) {
    return ok('assembler', { answer: OTHER_DEVICE_REPLY, primary: null });
  }

  // الأسعار اختيارية: لو تنسيقها وقع، الرد يكمل
  let priceBlock = '';
  if (needPrices) {
    try { priceBlock = priceRes ? formatPrices(priceRes, S) : S.priceFail; }
    catch (e) { console.log('[assembler] price format:', e && e.message); priceBlock = S.priceFail; }
  }

  let primary = null;
  if (isFirstReply) {
    const parsed = parseTagged(answer);
    const isFeature = /^ميزة أو إعداد/.test(fault) || parsed.kind === 'feature';
    const blocks = [S.welcome];

    if (isFeature) {
      blocks.push(buildFeatureBody(parsed) || answer);
      if (priceBlock) blocks.push(priceBlock);
    } else {
      blocks.push(S.intro);
      const proven = findProven(kbEntries);
      if (proven) blocks.push(S.proven(modelName, proven.n, proven.solution, proven.fromCustomer));
      if (parsed.warranty && profile.state === 'hit' && maybeInWarranty(profile.year)) blocks.push(S.warranty(profile.year));
      blocks.push(buildFaultBody(parsed, S) || answer);
      if (parsed.question) blocks.push(parsed.question.trim());
      if (priceBlock) blocks.push(priceBlock);
      blocks.push(S.outro);
      primary = primaryFromParsed(parsed, hash36, normKey);
    }
    answer = blocks.join('\n\n');
  } else if (priceBlock) {
    answer = answer + '\n\n' + priceBlock;
  }

  if (ended) answer = answer + '\n\n' + S.farewell;
  return ok('assembler', { answer, primary });
}
