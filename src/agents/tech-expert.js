// م. كريم، كبير الفنيين: التشخيص (بناء التعليمات والمحادثة ونداء Gemini).
import { ok, fail } from '../core/contract.js';
import { buildSystemPrompt } from '../prompt.js';
import { callGemini, extractAnswer, MODELS, MAIN_TIMEOUT_MS } from '../gemini.js';
import { sanitizeBase64 } from '../api.js';

const MAX_TEXT_LENGTH = 2000;

export async function techExpert(ctx) {
  const { rawMessages, isFirstReply } = ctx;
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
  const opts = isFirstReply
    ? { models: MODELS, timeoutMs: MAIN_TIMEOUT_MS, maxTokens: 4500, temperature: 0.2 }
    : { models: MODELS, timeoutMs: 20000, maxTokens: 700, temperature: 0.2 };

  let result = await callGemini(ctx.key, body, ctx.startedAt, opts);
  // عطل مؤقت في المتابعة: محاولة كمان لو لسه فيه وقت
  if (!result.ok && !isFirstReply && (result.code === 'upstream' || result.code === 'network') && Date.now() - ctx.startedAt < 20000) {
    result = await callGemini(ctx.key, body, ctx.startedAt, opts);
  }
  return result.ok ? ok('techExpert', { raw: extractAnswer(result.json) }) : fail('techExpert', { code: result.code });
}
