// الأسعار بتفصيل: قطعة، لحام، فك وتركيب، ثم الإجمالي. الإجمالي بيحسبه الكود مش النموذج.
// الجولة 3: السعر ما بيتسماش "سوق" إلا لو البحث رجّع مصادر فعلية، والبارسر بقى أسمح،
// وسؤال عن جهاز تاني بيرجع null (من غير قسم تكلفة)، وفشل البحث بيرجّع جملة "اسأل فني الصيانة".
import { callGemini, extractAnswer, MODELS, TOTAL_BUDGET_MS } from './gemini.js';
import { devName } from './text.js';

const LEAK = /نوع الشغل|بسيط مثل|دقيق على|مثال|اكتب|الأرجح|تقريبي|إجمالي|الإجمالي/;
const NAME_OK = /^[\u0621-\u064Aa-zA-Z0-9 +\-\/]{2,40}$/;

// الجملة اللي بتتقال لما ما نلاقيش سعر حقيقي من البحث (بعدها بييجي السعر التقريبي)
export const NO_SOURCE_NOTE =
  'احنا هنا دورنا نشخص العطل ونقولك الحلول التقنية بتاعته بدقة، ومش بنقدر نحدد أسعار قطع الغيار بالظبط عشان بتختلف من مكان لمكان ومن وقت للتاني حسب السوق. انزل اسأل فني الصيانة وهو هيقولك على السعر المظبوط وتكلفة التركيب.';

const toLatinDigits = (s) => String(s).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

function num(v) {
  const s = String(v);
  if (/\d\s*[-–—]\s*\d/.test(s)) return null; // مدى جوه خانة واحدة معناه الصيغة غلط
  const n = parseInt(s.replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) && n > 0 && n <= 200000 ? n : null;
}

// أي مدى أعلى من 4 أضعاف أدناه غالبًا رقم غلط، فبنرفضه
const okRange = (min, max) => min && max && max >= min && max <= min * 4;

function normType(t) {
  const s = String(t).replace(/[()\u0640]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/هاي|high/i.test(s)) return 'هاي كوبي';
  if (/كوبي|copy|شعبي|تقليد/i.test(s)) return 'كوبي';
  if (/خلع/.test(s)) return 'خلع';
  if (/أصل|اصل|اوريجينال|أوريجينال|original|oem/i.test(s)) return 'أصلي';
  return s;
}

const cleanName = (s) => String(s).replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();

// قطع محددة (من غير «الشريحة» المبهمة) — لاستخراج اسم القطعة لاستعلامات البحث
const PART_SPECIFIC = ['بيت الشريحة', 'فلاتة الباور', 'فلاته الباور', 'فلاتة باور', 'فلاته باور', 'سوكت الشحن', 'سوكت شحن', 'منفذ الشحن', 'أيسي الشحن', 'IC الشحن', 'أيسي الشبكة', 'الفلاتة', 'فلاتة', 'فلاته', 'التاتش', 'البصمة', 'الاهتزاز', 'اللوحة الأم', 'البوردة', 'الغطاء', 'الظهر', 'الميكروفون', 'المايك', 'السماعة', 'الكاميرا', 'البطارية', 'الشاشة', 'زرار'];

// اسم القطعة اللي نصح الفني بتغييرها: الأقرب بعد «تغيير/تركيب» أولًا، وإلا آخر ذكر
export function pickPart(texts) {
  for (const t of texts) {
    const s = String(t || '');
    const verbs = ['تغيير', 'تركيب', 'بقطعة جديدة', 'استبدال'];
    let p = -1;
    for (const v of verbs) { const i = s.lastIndexOf(v); if (i > p) p = i; }
    let best = '', at = Infinity;
    for (const w of PART_SPECIFIC) {
      const i = s.indexOf(w, p < 0 ? 0 : p);
      if (i >= 0 && i < at) { at = i; best = w; }
    }
    if (!best) {
      at = -1;
      for (const w of PART_SPECIFIC) { const i = s.lastIndexOf(w); if (i > at) { at = i; best = w; } }
    }
    if (best) return best;
  }
  return '';
}

// بوابة الحقيقة: كل رقم معروض لازم يكون موجود في نتائج البحث، واسم القطعة مذكور فيها — وإلا اختراع وبيتشال
export function verifyAgainstResearch(parsed, found) {
  const f = toLatinDigits(String(found || '')).replace(/[,٬]/g, '');
  const nums = new Set(f.match(/\d+/g) || []);
  // المطابقة بتشيل «ال» من أي مكان (مش من الأول بس): «فلاتة الباور» = «فلاتة باور»
  const norm = (s) => String(s || '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ال/g, '').replace(/\s+/g, '');
  const fNorm = norm(f);
  const inNums = (v) => nums.has(String(v));
  const nameHit = (name) => {
    const nName = norm(name);
    if (!nName) return true;
    if (fNorm.includes(nName) || nName.includes(fNorm)) return true;
    // أي مفردة حقيقية من اسم القطعة (٤ حروف+) موجودة في النتائج = مطابقة
    return norm(name).length >= 4 && String(name).split(/\s+/).some((t) => norm(t).length >= 4 && fNorm.includes(norm(t)));
  };
  const parts = new Map();
  for (const [name, vars] of parsed.parts) {
    const kept = vars.filter((v) => inNums(v.min) && inNums(v.max) && nameHit(name));
    if (kept.length) parts.set(name, kept);
  }
  const lineOk = (l) => (l && inNums(l.min) && inNums(l.max) ? l : null);
  const res = { ...parsed, parts, soft: lineOk(parsed.soft), solder: lineOk(parsed.solder), fit: lineOk(parsed.fit) };
  const has = parts.size || res.soft || res.solder || res.fit || res.self;
  return has ? res : null;
}

// يقبل فقط أسطرًا بصيغ ثابتة، وأي نص زايد أو تسريب من التعليمات بيتشال
export function parsePrices(raw) {
  const res = { parts: new Map(), solder: null, fit: null, soft: null, self: false, other: false, source: 'تقدير', sites: [] };
  const lines = toLatinDigits(raw).replace(/[*#`]+/g, '').split('\n');
  for (const line of lines) {
    const p = line.trim().split(/\s*\|\s*/);
    if (p[0] === 'غير' && p.length === 1) { res.other = true; continue; }
    if (p[0] === 'ذاتي' && p.length === 1) { res.self = true; continue; }
    if (p[0] === 'مصدر' && p.length === 2) { res.source = p[1] === 'سوق' ? 'سوق' : 'تقدير'; continue; }
    if (p[0] === 'قطعة' && p.length === 5) {
      const name = cleanName(p[1]);
      const type = normType(p[2]);
      const min = num(p[3]), max = num(p[4]);
      if (!okRange(min, max)) continue;
      if (!NAME_OK.test(name) || !NAME_OK.test(type) || LEAK.test(name) || LEAK.test(type)) continue;
      if (!res.parts.has(name)) res.parts.set(name, []);
      res.parts.get(name).push({ type, min, max });
      continue;
    }
    if ((p[0] === 'لحام' || p[0] === 'فك' || p[0] === 'سوفت') && p.length === 3) {
      const min = num(p[1]), max = num(p[2]);
      if (!okRange(min, max)) continue;
      res[p[0] === 'لحام' ? 'solder' : p[0] === 'فك' ? 'fit' : 'soft'] = { min, max };
    }
  }
  if (res.other) return { other: true };
  const hasAny = res.parts.size || res.solder || res.fit || res.soft || res.self;
  return hasAny ? res : null;
}

const range = (S, a, b) => (a === b ? a + ' ' + S.currency : a + ' ' + S.to + ' ' + b + ' ' + S.currency);

const PART_EN = [
  ['سوكت شحن', 'Charging port'], ['منفذ الشحن', 'Charging port'], ['شاشة', 'Screen'], ['بطاري', 'Battery'], ['فلاتة', 'Flex cable'],
  ['كاميرا', 'Camera'], ['سماعة', 'Speaker'], ['ميكروفون', 'Microphone'], ['مايك', 'Microphone'], ['بصمة', 'Fingerprint sensor'],
  ['لوحة', 'Motherboard'], ['بورد', 'Motherboard'], ['زرار', 'Button'], ['غطاء', 'Back cover'], ['ظهر', 'Back cover'], ['اهتزاز', 'Vibration motor']
];
function partEn(name) {
  const n = String(name || '');
  for (const [ar, en] of PART_EN) if (n.includes(ar)) return en;
  return /[\u0600-\u06FF]/.test(n) ? 'Replacement part' : n;
}

export function formatPrices(r, S) {
  const note = S.priceNoSource || NO_SOURCE_NOTE;
  const pt = S.partTypes || null;
  if (r.noPrice) return note;
  if (r.self && !r.parts.size && !r.solder && !r.fit && !r.soft) return S.selfFix;
  const lines = [];
  if (r.source !== 'سوق') { lines.push(note); lines.push(''); }
  lines.push(r.source === 'سوق' ? S.priceTitle : S.priceRoughTitle);
  let priced = 0;
  if (r.parts.size) {
    lines.push(S.partsLabel);
    for (const [name, vars] of r.parts) {
      for (const v of vars) lines.push((pt ? partEn(name) : name) + ' (' + (pt ? (pt[v.type] || v.type) : v.type) + '): ' + range(S, v.min, v.max));
      priced++;
    }
  }
  // بنعرض سعر القطعة بس. السوفت وير يظهر بس لو مفيش قطعة مسعّرة. مفيش مصنعية ولا لحام ولا إجمالي ولا سطر سوق ولا مصدر.
  if (!priced && r.soft) { lines.push(S.softLabel + ' ' + range(S, r.soft.min, r.soft.max)); priced++; }
  if (!priced) return note;
  return lines.join('\n');
}

// هل البحث رجّع مصادر ويب فعلية؟ (عشان ما نسميش تقدير النموذج "سعر سوق")
function groundingInfo(json) {
  const cand = json && json.candidates && json.candidates[0];
  const gm = cand && cand.groundingMetadata;
  const chunks = gm && Array.isArray(gm.groundingChunks) ? gm.groundingChunks : [];
  const sites = [];
  for (const c of chunks) {
    const t = c && c.web && c.web.title ? String(c.web.title).trim().toLowerCase() : '';
    if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(t) && !sites.includes(t)) sites.push(t);
  }
  return { grounded: chunks.length > 0, sites: sites.slice(0, 3) };
}

const FORMAT =
  'اكتب أسطرًا بهذه الصيغ فقط، وبدون أي شرح أو مقدمة أو خاتمة:\n' +
  'قطعة|اسم القطعة|النوع|أقل سعر|أعلى سعر\n' +
  'لحام|أقل سعر|أعلى سعر\n' +
  'فك|أقل سعر|أعلى سعر\n' +
  'سوفت|أقل سعر|أعلى سعر\n' +
  'مصدر|سوق\n' +
  'القواعد: سطر "قطعة" لكل قطعة ولكل نوع متاح منها، والنوع واحد من أربعة فقط: أصلي أو خلع أو هاي كوبي أو كوبي. ' +
  'القطعة المقصودة: لو العميل ذكر قطعة بالاسم (شاشة، بطارية، سوكت شحن، فلاتة...) فالأسعار لهذه القطعة فقط ولا تضف أي قطعة تانية. ' +
  'ولو سأل عن التكلفة من غير ما يحدد قطعة (زي: هيكلف كام؟ أو الموضوع ده بكام؟) فالمقصود هي القطعة اللي نصح الفني العميل بتغييرها أو إصلاحها في المحادثة، وليست أي قطعة تانية. ' +
  'حتى لو العميل ما قالش النوع، اكتب سطرًا لكل نوع متاح فعلًا في السوق لهذه القطعة (أصلي، خلع، هاي كوبي، كوبي)، وتجاهل الأنواع غير الموجودة لها. ' +
  'اسم القطعة كلمة أو كلمتين مثل: شاشة، بطارية، فلاتة، منفذ شحن، IC الشحن. ' +
  'سطر "لحام" فقط إذا كان العطل يحتاج لحامًا على اللوحة الأم. سطر "فك" هو مصنعية الفك والتركيب. ' +
  'الأرقام بالجنيه المصري وبالأرقام فقط (تجاهل أي سعر بعملة تانية)، وأعلى سعر لا يزيد عن أربعة أضعاف أقل سعر. اكتب "مصدر|سوق" إذا استندت إلى أسعار فعلية، واكتب "مصدر|تقدير" إذا قدّرتها. ' +
  'سطر "سوفت" هو مصنعية السوفت وير عند الفني (تفليش أو إعادة تثبيت النظام على الكمبيوتر)، واكتبه لوحده من غير سطر "قطعة" ولا "فك" لو العطل سوفت وير بس. ' +
  'إذا كان الفني في المحادثة نصح العميل يروح لفني لعمل السوفت وير فهو ليس مجانيًا: اكتب سطر "سوفت" ولا تكتب ذاتي. ' +
  'اكتب سطرًا واحدًا فقط: ذاتي، إذا كان الحل إعدادًا أو خطوة يعملها العميل بنفسه في البيت ولم يُنصح بالذهاب لفني. ' +
  'إذا كان سؤال العميل عن جهاز غير الجهاز المحدد (ماركة أو موديل مختلف)، أو كان سؤالًا مبهمًا مكمّلًا لحديث سابق عن جهاز تاني (زي: دي أسعار أنهي شاشة؟ أو كام الأصلي؟)، اكتب سطرًا واحدًا فقط: غير. ' +
  'إذا كان في التشخيص أكثر من عطل فاحسب للعطل الأرجح فقط. لا تكتب إجماليًا.\n';

export async function lookupPrices(KEY, startedAt, ctx, env) {
  const device =
    'الجهاز المحدد: ' + devName(ctx.brand, ctx.modelName) + '\n' +
    'نوع العيب: ' + ctx.fault + '\n' +
    (ctx.desc ? 'وصف العميل: ' + ctx.desc.slice(0, 300) + '\n' : '') +
    (ctx.convo
      ? 'المحادثة حتى الآن (الأحدث في الآخر):\n' + ctx.convo + '\n'
      : (ctx.lastBotText ? 'آخر تشخيص قدمه الفني: ' + ctx.lastBotText.slice(0, 900) + '\n' : '') +
        (ctx.prevUserText ? 'سؤال العميل السابق: ' + ctx.prevUserText.slice(0, 300) + '\n' : '')) +
    'سؤال العميل الآن: ' + ctx.lastText.slice(0, 300) + '\n\n';

  // المرحلة 1: بحث حقيقي بنتيجة حرة (البحث بيشتغل أحسن لما الرد مش مقيّد بصيغة)
  const researchPrompt =
    'ابحث في الإنترنت الآن عن الأسعار الحالية في السوق المصرية بالجنيه المصري. ' +
    'ابحث في مواقع قطع غيار الموبايل المصرية وجوميا ونون وأمازون مصر. ' +
    'أولًا حدد من المحادثة القطعة التي يقصدها العميل بالضبط (لو سأل عن قطعة بالاسم فهي هي، ولو سأل عن التكلفة بشكل عام فهي القطعة التي نصح الفني بتغييرها أو إصلاحها). ' +
    'ثم ابحث عن سعرها لنفس الموديل لكل نوع متاح (أصلي، خلع، هاي كوبي، كوبي)، وعن مصنعية الفك والتركيب في مصر. ' +
    'سعر القطعة = سعر شرائها كقطعة غيار منفصلة من السوق، وليس سعر إصلاح العطل في الورشة ولا مصنعية الصيانة. ' +
    'اكتب النتائج كنقاط قصيرة بالشكل: القطعة | النوع | السعر بالجنيه | الموقع. ' +
    'لا تكتب سعرًا إلا إذا وجدته فعلًا في نتيجة البحث لنفس الموديل أو لنفس القطعة، ولا تخمّن. ولو ما لقيتش سعرًا لنوع معين اكتب إنه غير متوفر.\n' +
    device;
  // استعلامات Firecrawl (لو مفعّل): اسم القطعة اللي نصح الفني بتغييرها + الجهاز — مش وصف العيب ولا نص سؤال العميل
  const phoneName = devName(ctx.brand, ctx.modelName);
  const part = pickPart([ctx.lastBotText, ctx.lastText, ctx.fault, ctx.desc]);
  const fcOpt = env ? {
    env, location: 'Egypt',
    queries: [
      (part ? 'سعر ' + part + ' ' + phoneName + ' قطعة غيار' : 'قطع غيار ' + phoneName + ' أسعار') + ' مصر جنيه',
      part ? part + ' ' + phoneName + ' أصلي خلع هاي كوبي سعر' : phoneName + ' أسعار قطع الغيار أصلي خلع'
    ]
  } : undefined;
  const convertPrompt = (found) =>
    'حوّل نتائج البحث التالية إلى الصيغة المطلوبة فقط. لا تضف أي رقم غير موجود في النتائج. ' +
    'اكتب "مصدر|سوق" فقط إذا كانت النتائج فيها أسعار فعلية.\n\nنتائج البحث:\n' + found.slice(0, 3500) + '\n\n' +
    device + FORMAT;
  const estimatePrompt =
    'قدّر من خبرتك أسعار قطع الغيار وأجور الصيانة في السوق المصرية لكل بند على حدة، لأن البحث لم يعطِ نتيجة. ' +
    'اجعل التقدير قريبًا من أسعار السوق الفعلية ولا تبالغ. ' +
    'مراجع تقريبية بالجنيه للمصنعية، عدّلها حسب الجهاز: سوفت وير أندرويد عادي من 100 إلى 200، والآيفون أعلى؛ ' +
    'لحام بسيط على البوردة من 500 إلى 1000؛ لحام دقيق (دوائر الباور أو الشبكة أو الإضاءة) من 1000 إلى 2000؛ شغل المعالج أو الذاكرة من 1800 إلى 3000.\n' +
    device + FORMAT + 'اكتب "مصدر|تقدير".\n';

  // الصفحة بتستنى 60 ثانية بس، فالأسعار لازم تخلص قبلها.
  // المرحلة الأولى (البحث) بسقف صارم 26 ثانية من بدء الطلب — عشان مرحلة التقدير تفضل متاحة دائمًا
  // (الشكل القديم كان البحث ياكل المهلة كلها والتقدير يتشال → «معرفتش أوصل لسعر» — ممنوع ده يحصل تاني).
  const t0 = Date.now();
  const left = () => Math.min(TOTAL_BUDGET_MS, 52000) - (Date.now() - t0);
  const RESEARCH_CAP_MS = 26000;
  let labourOnly = null;

  for (const m of MODELS) {
    if (Date.now() - t0 > RESEARCH_CAP_MS) break;
    const r = await callGemini(KEY, { contents: [{ role: 'user', parts: [{ text: researchPrompt }] }] }, startedAt, {
      models: [m], timeoutMs: Math.min(22000, Math.max(8000, RESEARCH_CAP_MS - (Date.now() - t0) - 8000)), maxTokens: 900, search: true, temperature: 0.1, fc: fcOpt
    });
    if (!r.ok) continue;
    const found = extractAnswer(r.json);
    if (!found || found.trim().length < 20) continue;
    const g = r.fc && r.fc.used ? { grounded: true, sites: r.fc.sites } : groundingInfo(r.json);
    if (Date.now() - t0 > RESEARCH_CAP_MS) break;
    const c = await callGemini(KEY, { contents: [{ role: 'user', parts: [{ text: convertPrompt(found) }] }] }, startedAt, {
      models: [MODELS[0]], timeoutMs: 10000, maxTokens: 600, temperature: 0
    });
    if (!c.ok) continue;
    let parsed = parsePrices(extractAnswer(c.json));
    if (!parsed) continue;
    if (parsed.other) return null; // سؤال عن جهاز تاني: ما نضيفش قسم تكلفة
    // بوابة «سوق»: رقم مش موجود في نتائج البحث = اختراع، والسطر بيتتشال — ومفيش «سوق» من غير grounding
    parsed = verifyAgainstResearch(parsed, found);
    if (!parsed) continue;
    parsed.source = parsed.source === 'سوق' && g.grounded ? 'سوق' : 'تقدير';
    parsed.sites = parsed.source === 'سوق' ? g.sites : [];
    if (parsed.parts.size || parsed.self || parsed.soft) return parsed;
    if (!labourOnly) labourOnly = parsed;
  }

  // التقدير الإجباري: الأرضية اللي بتضمن سعر تقريبي بدل «معرفتش» — بيشتغل دايمًا ما لم يجهد الوقت كله
  {
    const r = await callGemini(KEY, { contents: [{ role: 'user', parts: [{ text: estimatePrompt }] }] }, startedAt, {
      models: MODELS, timeoutMs: Math.min(12000, Math.max(5000, left())), maxTokens: 600, temperature: 0.1
    });
    if (r.ok) {
      const parsed = parsePrices(extractAnswer(r.json));
      if (parsed && parsed.other) return null;
      if (parsed) {
        parsed.source = 'تقدير';
        parsed.sites = [];
        if (parsed.parts.size || parsed.self || parsed.soft) return parsed;
        if (!labourOnly) labourOnly = parsed;
      }
    }
  }

  // مصنعية من غير سعر قطعة = رد ناقص، ما نعرضوش إلا لو فيه لحام
  if (labourOnly && labourOnly.solder) return labourOnly;
  return { noPrice: true };
}
