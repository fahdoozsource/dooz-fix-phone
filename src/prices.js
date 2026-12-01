// الأسعار بتفصيل (بند 11 و25): قطعة، لحام، فك وتركيب، ثم الإجمالي. الإجمالي بيحسبه الكود مش النموذج.
import { callGemini, extractAnswer, MODELS, TOTAL_BUDGET_MS } from './gemini.js';

const LEAK = /نوع الشغل|بسيط مثل|دقيق على|مثال|اكتب|الأرجح|تقريبي|إجمالي|الإجمالي/;
const NAME_OK = /^[\u0621-\u064Aa-zA-Z0-9 +\-\/]{2,40}$/;

const toLatinDigits = (s) => String(s).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

function num(v) {
  const n = parseInt(String(v).replace(/[,،\s]/g, ''), 10);
  return Number.isFinite(n) && n > 0 && n <= 200000 ? n : null;
}

// يقبل فقط أسطرًا بصيغ ثابتة، وأي نص زايد أو تسريب من التعليمات بيتشال
export function parsePrices(raw) {
  const res = { parts: new Map(), solder: null, fit: null, self: false, source: 'تقدير' };
  const lines = toLatinDigits(raw).replace(/[*#`]+/g, '').split('\n');
  for (const line of lines) {
    const p = line.trim().split(/\s*\|\s*/);
    if (p[0] === 'ذاتي' && p.length === 1) { res.self = true; continue; }
    if (p[0] === 'مصدر' && p.length === 2) { res.source = p[1] === 'سوق' ? 'سوق' : 'تقدير'; continue; }
    if (p[0] === 'قطعة' && p.length === 5) {
      const [, name, type, a, b] = p;
      const min = num(a), max = num(b);
      if (!min || !max || max < min) continue;
      if (!NAME_OK.test(name) || !NAME_OK.test(type) || LEAK.test(name) || LEAK.test(type)) continue;
      if (!res.parts.has(name)) res.parts.set(name, []);
      res.parts.get(name).push({ type, min, max });
      continue;
    }
    if ((p[0] === 'لحام' || p[0] === 'فك') && p.length === 3) {
      const min = num(p[1]), max = num(p[2]);
      if (!min || !max || max < min) continue;
      res[p[0] === 'لحام' ? 'solder' : 'fit'] = { min, max };
    }
  }
  const hasAny = res.parts.size || res.solder || res.fit || res.self;
  return hasAny ? res : null;
}

const range = (S, a, b) => (a === b ? a + ' ' + S.currency : a + ' ' + S.to + ' ' + b + ' ' + S.currency);

export function formatPrices(r, S) {
  if (r.self && !r.parts.size && !r.solder && !r.fit) return S.selfFix;
  const lines = [S.priceTitle];
  let lo = 0, hi = 0, items = 0;
  if (r.parts.size) {
    lines.push(S.partsLabel);
    for (const [name, vars] of r.parts) {
      for (const v of vars) lines.push(name + ' (' + v.type + '): ' + range(S, v.min, v.max));
      lo += Math.min(...vars.map((v) => v.min));
      hi += Math.max(...vars.map((v) => v.max));
      items++;
    }
  }
  if (r.solder) { lines.push(S.solderLabel + ' ' + range(S, r.solder.min, r.solder.max)); lo += r.solder.min; hi += r.solder.max; items++; }
  if (r.fit) { lines.push(S.fitLabel + ' ' + range(S, r.fit.min, r.fit.max)); lo += r.fit.min; hi += r.fit.max; items++; }
  lines.push(S.totalLabel + ' ' + range(S, lo, hi));
  lines.push(r.source === 'سوق' ? S.priceMarket : S.priceApprox);
  return lines.join('\n');
}

const FORMAT =
  'اكتب أسطرًا بهذه الصيغ فقط، وبدون أي شرح أو مقدمة أو خاتمة:\n' +
  'قطعة|اسم القطعة|النوع|أقل سعر|أعلى سعر\n' +
  'لحام|أقل سعر|أعلى سعر\n' +
  'فك|أقل سعر|أعلى سعر\n' +
  'مصدر|سوق\n' +
  'القواعد: سطر "قطعة" لكل قطعة ستتغير ولكل نوع متاح منها (أصلي أو خلع أو هاي كوبي أو كوبي)، واسم القطعة كلمة أو كلمتين مثل: شاشة، بطارية، فلاتة، منفذ شحن، IC الشحن. ' +
  'سطر "لحام" فقط إذا كان العطل يحتاج لحامًا على اللوحة الأم. سطر "فك" هو مصنعية الفك والتركيب. ' +
  'الأرقام بالجنيه المصري وبالأرقام فقط. اكتب "مصدر|سوق" إذا وجدت أسعارًا فعلية في البحث، واكتب "مصدر|تقدير" إذا قدّرتها. ' +
  'إذا كان الحل إعدادًا أو سوفت وير يعمله العميل بنفسه اكتب سطرًا واحدًا فقط: ذاتي. ' +
  'إذا كان في التشخيص أكثر من عطل فاحسب للعطل الأرجح فقط. لا تكتب إجماليًا.\n';

export async function lookupPrices(KEY, startedAt, ctx) {
  const device =
    'الجهاز: ' + ctx.brand + ' ' + ctx.modelName + '\n' +
    'نوع العيب: ' + ctx.fault + '\n' +
    (ctx.desc ? 'وصف العميل: ' + ctx.desc.slice(0, 300) + '\n' : '') +
    (ctx.lastBotText ? 'آخر تشخيص قدمه الفني: ' + ctx.lastBotText.slice(0, 900) + '\n' : '') +
    'سؤال العميل الآن: ' + ctx.lastText.slice(0, 300) + '\n\n';

  const searchPrompt = 'ابحث في الإنترنت الآن عن الأسعار الحالية في السوق المصرية لكل بند على حدة.\n' + device + FORMAT;
  const estimatePrompt =
    'قدّر من خبرتك أسعار قطع الغيار وأجور الصيانة في السوق المصرية لكل بند على حدة، لأن البحث لم يعطِ نتيجة.\n' +
    device + FORMAT + 'اكتب "مصدر|تقدير".\n';

  for (const m of MODELS) {
    if (TOTAL_BUDGET_MS - (Date.now() - startedAt) < 4000) break;
    const r = await callGemini(KEY, { contents: [{ role: 'user', parts: [{ text: searchPrompt }] }] }, startedAt, {
      models: [m], timeoutMs: 20000, maxTokens: 700, search: true, temperature: 0.1
    });
    if (!r.ok) continue;
    const parsed = parsePrices(extractAnswer(r.json));
    if (parsed) return parsed;
  }

  if (TOTAL_BUDGET_MS - (Date.now() - startedAt) >= 4000) {
    const r = await callGemini(KEY, { contents: [{ role: 'user', parts: [{ text: estimatePrompt }] }] }, startedAt, {
      models: MODELS, timeoutMs: 15000, maxTokens: 600, temperature: 0.1
    });
    if (r.ok) {
      const parsed = parsePrices(extractAnswer(r.json));
      if (parsed) { parsed.source = 'تقدير'; return parsed; }
    }
  }
  return null;
                                 }
