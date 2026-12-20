// وكيل التحليل العميق — الصياغة بس. الحقائق والأرقام والاستنتاجات كلها حتمية من src/analysis.js.
// الموديل بيصيغ رسالة العميل وملاحظة الفني بأسلوب إنساني، والمدقق بيراجع: أي تسمية قطعة في مستوى zone = رفض ورجوع للرسائل الحتمية.
import { ok, fail } from '../core/contract.js';
import { callGemini, extractAnswer, MODELS } from '../gemini.js';
import { buildAnalystPrompt, validateCustomerMessage } from '../analysis.js';

function extractJson(text) {
  const s = String(text || '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (_) { return null; }
}

export async function deepAnalyst(ctx) {
  const system = buildAnalystPrompt(ctx.analysis, ctx.device || {}, ctx.conversation || '');
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: 'صيغ الرسائل الثلاث دلوقتي بالـ JSON المطلوب.' }] }]
  };
  // الموديلات الأخف أولًا (ممنوع قلب الترتيب)
  const result = await callGemini(ctx.key, body, ctx.startedAt, { models: MODELS, timeoutMs: 20000, maxTokens: 900, temperature: 0.3 });
  if (!result.ok) return fail('deepAnalyst', { code: result.code });
  const j = extractJson(extractAnswer(result.json));
  const ar = j && typeof j.customer_message_ar === 'string' ? j.customer_message_ar.trim() : '';
  const en = j && typeof j.customer_message_en === 'string' ? j.customer_message_en.trim() : '';
  const note = j && typeof j.technician_note === 'string' ? j.technician_note.trim() : '';
  // سلّم الدليل على الرسالة: لو سمّت قطعة في مستوى zone، الرفض قاطع ونرجع للرسائل الحتمية
  const v = validateCustomerMessage(ar, ctx.analysis.level, 'ar');
  if (!ar || !en || !note || !v.ok) return fail('deepAnalyst', { code: 'shape' });
  return ok('deepAnalyst', { messages: { customer_message_ar: ar, customer_message_en: en, technician_note: note } });
}
