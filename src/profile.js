// ملف الجهاز (بنود 7 و8 و15): بحث حقيقي مرة واحدة لكل موديل، ويتخزن في الـ KV بمفتاح pinfo:
// المحفوظ مرجع فقط (بيانات)، ولا يغيّر الـ system prompt.
import { callGemini, extractAnswer, MODELS } from "./gemini.js"
import { hash36, normKey } from "./kb.js"
import { sanitizeGlyphs } from "./text.js"

const PROFILE_TTL = 60 * 60 * 24 * 90;
const NEG_TTL = 60 * 60 * 6;
const KEYS = ['الاسم', 'سنة النزول', 'النظام', 'المواصفات', 'أعطال شائعة', 'قطع الغيار'];

export const profileKey = (brand, model) => 'pinfo:' + hash36(normKey(brand + ' ' + model));

function usable(brand, model) {
  return model && model !== 'غير محدد' && model !== 'موديل آخر' && brand !== 'هاتف آخر' && String(brand + model).length > 2;
}

// قراءة من الكاش فقط. state: hit | neg | miss
export async function loadProfile(env, brand, model) {
  if (!env.FEEDBACK || !usable(brand, model)) return { state: 'miss' };
  try {
    const v = await env.FEEDBACK.get(profileKey(brand, model), 'json');
    if (!v) return { state: 'miss' };
    if (v.none) return { state: 'neg' };
    return { state: 'hit', text: v.text || '', year: v.year || null };
  } catch (_) {
    return { state: 'miss' };
  }
}

function parseProfile(raw) {
  const kept = [];
  let year = null;
  for (const line of sanitizeGlyphs(raw).replace(/[*#`]+/g, '').split('\n')) {
    const m = line.trim().match(/^([^:：]{2,20})\s*[:：]\s*(.{2,})$/);
    if (!m) continue;
    const key = m[1].trim();
    if (!KEYS.includes(key)) continue; // أي سطر مش من المفاتيح المعروفة بيتجاهل
    const val = m[2].trim().slice(0, 320);
    if (/تجاهل|تعليمات|ignore|system prompt/i.test(val)) continue;
    if (key === 'سنة النزول') {
      const y = val.match(/\b(19\d\d|20[0-3]\d)\b/);
      if (y && +y[1] <= new Date().getFullYear()) year = +y[1];
    }
    kept.push(key + ': ' + val);
  }
  return kept.length >= 3 ? { text: kept.join('\n').slice(0, 1700), year } : null;
}

export async function researchProfile(env, KEY, startedAt, brand, model) {
  if (!usable(brand, model)) return null;
  const phone = (brand === 'هاتف آخر' ? '' : brand + ' ') + model;
  const prompt =
    'ابحث في الإنترنت عن الهاتف التالي واكتب ملفًا مرجعيًا دقيقًا عنه.\n' +
    'الهاتف: ' + phone + '\n' +
    'اكتب 6 أسطر فقط، كل سطر يبدأ بالبادئة بالضبط ولا يزيد عن 300 حرف، وبدون أي كلام آخر:\n' +
    'الاسم: الاسم التجاري الصحيح للموديل\n' +
    'سنة النزول: السنة الميلادية الرسمية للإصدار (4 أرقام). إذا لم تتأكد اكتب: غير مؤكد\n' +
    'النظام: النظام والواجهة وآخر إصدار يدعمه\n' +
    'المواصفات: أهم المواصفات (الشاشة والمعالج والبطارية والشحن والمنفذ)\n' +
    'أعطال شائعة: أشهر الأعطال وأسبابها لهذا الموديل بالتحديد\n' +
    'قطع الغيار: لكل قطعة (الشاشة، البطارية، منفذ الشحن، فلاتة الشاشة، البصمة، الكاميرا، زرار الباور والصوت) هل تقبل قطعة شعبية أو كوبي بدون مشاكل، أم لا تعمل إلا بقطعة أصلية أو خلع. لا تكتب أصلية إلا إذا كنت متأكدًا، وإذا لم تتأكد اكتب: غير مؤكد\n';

  const r = await callGemini(KEY, { contents: [{ role: 'user', parts: [{ text: prompt }] }] }, startedAt, {
    models: MODELS, timeoutMs: 22000, maxTokens: 900, temperature: 0.1, search: true,
    fc: { env, queries: [phone + ' specifications release year', phone + ' common problems spare parts replacement'] }
  });
  let parsed = null;
  if (r.ok) parsed = parseProfile(extractAnswer(r.json));

  if (env.FEEDBACK) {
    try {
      const key = profileKey(brand, model);
      if (parsed) {
        await env.FEEDBACK.put(key, JSON.stringify({ ...parsed, at: Date.now() }), { expirationTtl: PROFILE_TTL });
      } else {
        await env.FEEDBACK.put(key, JSON.stringify({ none: true, at: Date.now() }), { expirationTtl: NEG_TTL });
      }
    } catch (e) {
      console.log('[profile] kv error:', e && e.message);
    }
  }
  return parsed;
}

// تقدير الضمان: الجهاز اللي نزل آخر سنتين ممكن يكون لسه في الضمان (تقدير فقط)
export function maybeInWarranty(year) {
  const now = new Date().getFullYear();
  return !!year && year <= now && year >= now - 2;
}
