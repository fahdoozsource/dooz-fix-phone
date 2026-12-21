// وكيل الفاحص والكاشف (شيلد): يقرأ نتيجة المحرّك المنهجي ويسمي التهديد «بالتحديد» مع سرد احترافي.
// القاعدة زي التشخيص: الحكم المنهجي هو المرجع (الأدلة أصلًا)، والوكيل بيسمّي ويشرح — من غير تخمين أبدًا.
// معزول ديناميكيًا: أي عطل ما يوقعش الفحص (النتيجة المنهدية بتنزل كده كده).
import { callGemini, extractAnswer } from '../gemini.js';
import { verdictSummary } from '../shield/verdict.js';

function parseJson(text) {
  const m = String(text || '').match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch (_) { return null; }
}

export async function analyzeWithAgent(env, verdict, lang) {
  const base = {
    threat_ar: verdictSummary(verdict, 'ar'),
    threat_en: verdictSummary(verdict, 'en'),
    detail_ar: '',
    detail_en: '',
    agent: false
  };
  const KEY = env && env.GEMINI_API_KEY;
  if (!KEY || verdict.verdict === 'clean') return base; // النظيف ما يحتاجش سرد

  try {
    const evidenceLines = verdict.evidence.slice(0, 10).map((e) => '- ' + e.key + ': ' + (e.detail || '')).join('\n');
    const prompt =
      'أنت وكيل كشف تهديدات في Dooz Shield. نتيجة فحص منهجي لـ' + (verdict.kind === 'file' ? 'ملف' : 'رابط') + ':\n' +
      'الموضوع: ' + verdict.subject + '\n' +
      'الحكم المنهجي: ' + verdict.verdict + ' (score ' + verdict.score + ')' + '\n' +
      'أنواع الهجمة: ' + verdict.attack_types.map((t) => t.id).join(', ') + '\n' +
      'الأدلة:\n' + evidenceLines + '\n\n' +
      'المطلوب: سمّي التهديد «بالتحديد» (نوع + شرح قصير لآلية الهجوم) بالعربي والإنجليزي، معتمدًا على الأدلة فوق بس.\n' +
      'لو الأدلة مش كافية لحكم أدق، قول كده صريحًا. من غير أي تخمين.\n' +
      'رجّع JSON فقط: {"threat":"...","threat_en":"...","detail":"...","detail_en":"..."} (كل نص أقصى 300 حرف)';
    const r = await callGemini(KEY, { contents: [{ role: 'user', parts: [{ text: prompt }] }] }, Date.now(), {
      models: ['gemini-3.5-flash-lite'], timeoutMs: 15000, maxTokens: 700, temperature: 0.1
    });
    const j = parseJson(r.ok ? extractAnswer(r.json) : '');
    if (j && (j.threat || j.detail)) {
      return {
        threat_ar: String(j.threat || base.threat_ar).slice(0, 300),
        threat_en: String(j.threat_en || base.threat_en).slice(0, 300),
        detail_ar: String(j.detail || '').slice(0, 300),
        detail_en: String(j.detail_en || '').slice(0, 300),
        agent: true
      };
    }
  } catch (e) {
    console.log('[shield-analyst] skipped:', e && e.message);
  }
  return base;
}
