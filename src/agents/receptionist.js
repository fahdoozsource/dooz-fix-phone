// سلمى، الاستقبال: تفهم نوع الرسالة (شكر، سعر، نتيجة الحل).
import { ok } from '../core/contract.js';
import { isPriceQuestion, isThanksOnly, detectSignal } from '../text.js';

export function receptionist(ctx) {
  const { lastText, lastHasImage, isFirstReply } = ctx;
  const thanks = !lastHasImage && isThanksOnly(lastText);
  return ok('receptionist', {
    thanksOnly: !isFirstReply && thanks,
    signal: isFirstReply ? null : thanks ? 'solved' : detectSignal(lastText),
    priceQuestion: isPriceQuestion(lastText)
  });
}
