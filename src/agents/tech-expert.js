// م. كريم، كبير الفنيين: التشخيص (بناء التعليمات والمحادثة ونداء Gemini).
// بوابة صفر أخطاء: الرد الأول لازم يبقى مكتمل الوسوم (سبب + حل) قبل ما يتبعت للعميل،
// وإلا بيتعاد مرة واحدة بتنبيه إصلاح — وبعدين نرجع باللي عندنا بدل رسالة خطأ.
import { ok, fail } from '../core/contract.js';
import { buildSystemPrompt } from '../prompt.js';
import { callGemini, extractAnswer, MODELS, MAIN_TIMEOUT_MS, TOTAL_BUDGET_MS } from '../gemini.js';
import { parseTagged } from '../text.js';
import { sanitizeBase64 } from '../api.js';

const MAX_TEXT_LENGTH = 2000;
const REPAIR_MIN_BUDGET_MS = 20000; // متسع أدنى عشان نجرّب الإصلاح

// هل الرد ناقص أو مكسور ويحتاج إعادة؟ (فارغ / رد أول للعطل من غير أسباب وحلول كاملة)
export function needsRepair(raw, isFeature, isFirstReply) {
  const text = String(raw || '').trim();
  if (!text) return true;
  if (!isFirstReply) return false;
  if (isFeature) return text.length < 20;
  const parsed = parseTagged(text);
  return !parsed.problems.some((p) => p.cause.trim() && p.fix.trim());
}

export async function techExpert(ctx) {
  const { rawMessages, isFirstReply } = ctx;
  const isFeature = /^ميزة أو إعداد/.test((ctx.promptInput && ctx.promptInput.fault) || '');
  const system = buildSystemPrompt(ctx.promptInput);

  const history = rawMessages.map((m) => {
    const parts = [];
    const text = typeof m.text === 'string' ? m.text.slice(0, MAX_TEXT_LENGTH).trim() : '';
    if (text) parts.push({ text });
    const base64Data = m.media && m.media.data ? sanitizeBase64(m.media.data) : '';
    if (base64Data) {
      const mimeType =
        m.media && typeof m.media.mimeType === 'string' && m.media.mimeType.startsWith('image/') ? m.media.mimeType : 'image/jpeg';
      parts.push({ inlineData: { mimeType, data: base64Data } });
    }
    if (parts.length === 0) parts.push({ text: ' ' });
    return { role: m.role === 'user' ? 'user' : 'model', parts };
  });

  const body = { systemInstruction: { parts: [{ text: system }] }, contents: history };

  // بند 9: الرد الأول بيشيل حد الكلمات، فرفعنا maxTokens والمهلة
  // الموديلات الأخف أولًا (MODELS = ترتيب الأصل) عشان الرد يفضل سريع
  const opts = isFirstReply
    ? { models: MODELS, timeoutMs: MAIN_TIMEOUT_MS, maxTokens: 4500, temperature: 0.2 }
    : { models: MODELS, timeoutMs: 20000, maxTokens: 700, temperature: 0.2 };

  let result = await callGemini(ctx.key, body, ctx.startedAt, opts);
  // عطل مؤقت في المتابعة: محاولة كمان لو لسه فيه وقت
  if (!result.ok && !isFirstReply && (result.code === 'upstream' || result.code === 'network') && Date.now() - ctx.startedAt < 20000) {
    result = await callGemini(ctx.key, body, ctx.startedAt, opts);
  }
  if (!result.ok) return fail('techExpert', { code: result.code });
  let raw = extractAnswer(result.json);

  // زيرو أخطاء: لو الرد ناقص أو مش مترتب بالوسوم، نطلب إصلاحًا واحدًا بدل ما نبعته مكسور
  if (needsRepair(raw, isFeature, isFirstReply) && Date.now() - ctx.startedAt < TOTAL_BUDGET_MS - REPAIR_MIN_BUDGET_MS) {
    const fixBody = JSON.parse(JSON.stringify(body));
    fixBody.systemInstruction.parts[0].text += isFeature
      ? '\n\nتنبيه حرج: ردك السابق لم يصل كشرح خطوات واضح ومكتمل. أعد كتابة الشرح كاملًا في أسطر مرتبة تبدأ مباشرة بالخطوات.'
      : '\n\nتنبيه حرج: ردك السابق لم يحتوي على الوسوم المطلوبة تمامًا. أعد إخراج التشخيص بالوسوم حرفيًا بهذا الشكل: «نوع: عطل» ثم لكل سبب سطر يبدأ بـ «س:» يتبعه سطر يبدأ بـ «ح:»، وفي النهاية سطر واحد «سؤال:». لا تكتب أي مقدمات.';
    const retry = await callGemini(ctx.key, fixBody, ctx.startedAt, { ...opts, temperature: 0.1 });
    const fixed = retry.ok ? extractAnswer(retry.json) : '';
    if (!needsRepair(fixed, isFeature, isFirstReply)) raw = fixed;
  }
  return ok('techExpert', { raw });
}
