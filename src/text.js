// أدوات النص: كشف النوايا، وبناء عناوين المشاكل بالكود.

export function normalizeAr(text) {
  return String(text || '')
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[إأآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

export function isPriceQuestion(text) {
  const norm = normalizeAr(text).replace(/(.)\1{2,}/g, '$1');
  if (!norm) return false;
  const STRONG = [
    'سعر', 'اسعار', 'تكلف', 'تكاليف', 'يكلف', 'كلفني', 'مصنعي', 'ثمن', 'فلوس', 'فلوص',
    'بكام', 'بكم', 'قد ايه', 'قد اي', 'قد كام', 'هياخد', 'هياخذ', 'حسابه', 'حسابها', 'حسابك',
    'اجره', 'اجرت', 'ادفع', 'غالي', 'رخيص', 'ميزانيه', 'الحسبه', 'يقف عليا', 'تقف عليا', 'هيقف عليا', 'هتقف عليا', 'هتعمل كام', 'هدفع', 'price', 'pricing', 'cost', 'how much', 'how many egp', 'expensive', 'cheap', 'budget', 'quote', 'fees'
  ];
  if (STRONG.some((w) => norm.includes(w))) return true;
  const WORDS = new Set(['كام', 'كم', 'هدفع', 'ادفع', 'هيدفع', 'يدفع', 'اتكلف', 'هتكلف']);
  const tokens = norm.split(/[\s،,.؟?!:؛]+/).filter(Boolean);
  return tokens.some((w) => WORDS.has(w) || WORDS.has(w.replace(/^[وبل]/, '')));
}

export function isThanksOnly(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 60) return false;
  const norm = normalizeAr(t);
  const hasThanks =
    /(شكرا|متشكر|مشكور|تسلم|يسلمو|جزاك|بارك الله|ربنا يكرمك|الله يكرمك|كتر خيرك|الف شكر|ربنا يبارك|thanks|thank you|thx|appreciate|cheers)/.test(norm);
  if (!hasThanks) return false;
  const hasMore = /[؟?]|(لسه|لكن|بس |مشكله|ازاي|ليه|هل |عندي|جربت|تاني|كمان|\b(but|still|how|why|what|also|again|not)\b)/.test(norm);
  const words = norm.split(/\s+/).filter(Boolean);
  return !hasMore && words.length <= 6;
}


export function detectSignal(text) {
  const n = normalizeAr(text);
  if (!n || n.length > 400) return null;
  if (/(that['’]?s wrong|you are wrong|you['’]?re wrong|incorrect|not correct)/.test(n)) return 'correction';
  if (/(still (not|broken|the same|happening|there)|did not work|didn['’]?t work|does not work|doesn['’]?t work|same problem|no change|did not help|didn['’]?t help|not fixed)/.test(n)) return 'unsolved';
  if (/(it works|it['’]?s working|working now|that worked|it worked|fixed it|it is fixed|problem solved|solved it)/.test(n)) return 'solved';
  if (/(كلامك غلط|ردك غلط|الحل غلط|المعلومه غلط|معلومه غلط|دي غلط|ده غلط|دا غلط|مش صح|مش صحيح|غير صحيح|مش دقيق|غلطان|الصح انه|الصح ان|الصحيح انه|تصحيح|صحح)/.test(n)) return 'correction';
  if (/(لسه|لسا|ماتحلت|ما اتحلت|مش اتحلت|مفيش فايده|مفيش فرق|نفس المشكله|برضو|برده|ما نفع|منفع|مش زبط|مازبط|مفيش تغيير)/.test(n)) return 'unsolved';
  if (/(اتحلت|اشتغل|زبطت|زبط|تمام الحمد|الحمد لله|نجح|اتصلح|رجعت تشتغل|بقت تمام)/.test(n)) return 'solved';
  return null;
}

// اسم الجهاز كامل بدون تكرار (Redmi + Redmi Note 15 = Redmi Note 15)
export function devName(brand, model) {
  const b = String(brand || '').trim(), m = String(model || '').trim();
  if (!b || b === 'هاتف آخر') return m;
  const ml = m.toLowerCase(), bl = b.toLowerCase();
  if (ml.startsWith(bl)) return m;
  // الموديل بيحوي اسم الماركة أو جزء منها (زي «Apple iPhone» + «iPhone 14») → الموديل لوحده، من غير تكرار
  const words = bl.split(/[\s/]+/).filter((w) => w.length >= 3);
  if (words.some((w) => ml.includes(w))) return m;
  return (b + ' ' + m).trim();
}

// أول رسالة للعميل (نفس قالب الموقع بالضبط، واسم الجهاز من غير تكرار الماركة)
export function firstUserText(brand, model, fault, desc, lang) {
  const name = devName(brand, model);
  const f = String(fault || '').trim();
  const d = String(desc || '').trim();
  return String(lang || '').toLowerCase().startsWith('en')
    ? 'Hello, I have a ' + name + '. The problem: ' + f + (d ? '. ' + d : '')
    : 'السلام عليكم، معايا ' + name + '، والمشكلة: ' + f + (d ? '. ' + d : '');
}

// كلمات قطع الغيار: ذكرها في سؤال العميل = سؤال عن نفس الجهاز المحدد (مش جهاز تاني)
const PART_WORDS = [
  'فلاتة الباور', 'فلاته الباور', 'فلاتة باور', 'فلاته باور', 'فلاتة', 'فلاته', 'الفلاتة',
  'شاشة', 'بطارية', 'بطاريه', 'سوكت', 'منفذ الشحن', 'تاتش', 'البصمة', 'بصمة',
  'مايك', 'ميكروفون', 'سماعة', 'كاميرا', 'زرار', 'لوحة الأم', 'اللوحة الأم', 'بوردة', 'البوردة',
  'غطاء', 'الظهر', 'اهتزاز', 'بيت الشريحة', 'أيسي', 'IC الشحن', 'الشبكة'
];

export function hasPartWord(text) {
  const s = String(text || '');
  return PART_WORDS.some((w) => s.includes(w));
}

// ماركات تانية غير ماركة الجهاز الحالي
const OTHER_BRAND_WORDS = [
  'samsung', 'iphone', 'apple', 'oppo', 'redmi', 'xiaomi', 'realme', 'vivo', 'huawei', 'honor',
  'tecno', 'infinix', 'nokia', 'sony', 'lg', 'lenovo', 'motorola', 'zte', 'google', 'pixel',
  'oneplus', 'asus', 'nothing', 'itel', 'nubia',
  'سامسونج', 'ايفون', 'أيفون', 'أبل', 'اوبو', 'أوبو', 'شاومي', 'ريلمي', 'فيفو', 'هواوي',
  'هونر', 'تكنو', 'انفنيكس', 'إنفنيكس', 'نوكيا', 'سوني', 'لينوفو', 'موتورولا', 'جوجل', 'وان بلس'
];

export function mentionsOtherBrand(text, brand) {
  const s = String(text || '').toLowerCase();
  const cur = String(brand || '').toLowerCase();
  return OTHER_BRAND_WORDS.some((w) => s.includes(w) && !cur.includes(w));
}

// الرد اللي بيقول «روح لجهاز تاني» (الجملة الثابتة أو الوسم)
export function isOtherDeviceReply(text) {
  const s = String(text || '');
  return s.includes('اختيار جهاز تاني') || s.includes('تليفون تاني') || s.includes('another phone');
}

// هل رد «جهاز تاني» ده غلط وسؤال العميل في الحقيقة عن نفس الجهاز؟
// الحارس الحتمي: ذكر قطعة أو اسم جهازه في آخر سؤال + مفيش ماركة/موديل تاني + مش وسط حديث عن جهاز تاني
function mentionsOtherModel(text, model) {
  const s = String(text || '').toLowerCase();
  const cur = String(model || '').toLowerCase();
  const toks = s.match(/[a-z]{0,4}\d{1,4}[a-z]{0,3}/g) || [];
  return toks.some((t) => t.length >= 2 && !cur.includes(t));
}

export function isOtherDeviceMisfire(rawAnswer, messages, brand, model) {
  if (!isOtherDeviceReply(rawAnswer)) return false;
  const msgs = (Array.isArray(messages) ? messages : []).map((m) => ({
    role: m && m.role,
    text: String((m && m.text) || ''),
  }));
  const userTexts = msgs.filter((m) => m.role === 'user').map((m) => m.text);
  if (userTexts.some((t) => mentionsOtherBrand(t, brand) || mentionsOtherModel(t, model))) return false;
  const last = userTexts[userTexts.length - 1] || '';
  if (!last.trim()) return false;
  const ml = String(model || '').toLowerCase().slice(0, 6);
  const nameHit = ml.length > 2 && last.toLowerCase().includes(ml);
  if (nameHit) return true;
  if (!hasPartWord(last)) return false;
  // وسط حديث عن جهاز تاني (رد سابق بالجملة الثابتة) وسؤال مبهم من غير اسم جهازه → يفضل جهاز تاني
  const prevBots = msgs.filter((m) => m.role !== 'user').map((m) => m.text);
  return !prevBots.some((t) => isOtherDeviceReply(t));
}

// التنظيف وقاموس التصحيح اتنقلوا لوكيل المدقق (أ. هدى)
export { fixText, sanitizeGlyphs, cleanAnswer } from './agents/editor-agent.js';

/* ===== بند 6 و9 و10: الكود هو اللي يبني العناوين والرسائل الثابتة ===== */

// النموذج بيكتب بوسوم بسيطة: نوع: / ضمان: / س: / ح: / سؤال:
export function parseTagged(raw) {
  const out = { kind: null, warranty: false, problems: [], question: '', free: [] };
  let cur = null;
  let mode = null;
  for (const l of String(raw || '').split('\n').map((x) => x.trim()).filter(Boolean)) {
    let m;
    if ((m = l.match(/^نوع\s*[:：]\s*(.+)$/))) { out.kind = /ميز|اعداد|إعداد/.test(m[1]) ? 'feature' : 'fault'; mode = null; continue; }
    if ((m = l.match(/^ضمان\s*[:：]\s*(.+)$/))) { out.warranty = /^(نعم|ايوه|أيوه)/.test(m[1].trim()); mode = null; continue; }
    if ((m = l.match(/^سؤال\s*[:：]\s*(.*)$/))) { out.question = m[1]; mode = 'q'; continue; }
    if ((m = l.match(/^س\s*[:：]\s*(.*)$/))) { cur = { cause: m[1], fix: '' }; out.problems.push(cur); mode = 'cause'; continue; }
    if ((m = l.match(/^ح\s*[:：]\s*(.*)$/))) {
      if (!cur) { cur = { cause: '', fix: '' }; out.problems.push(cur); }
      cur.fix = m[1]; mode = 'fix'; continue;
    }
    if (mode === 'cause' && cur) cur.cause += ' ' + l;
    else if (mode === 'fix' && cur) cur.fix += '\n' + l;
    else if (mode === 'q') out.question += ' ' + l;
    else out.free.push(l);
  }
  return out;
}

const stripTitle = (s) => String(s || '').replace(/^\s*المشكل[ةه]\s+[^\s:：]+(\s+عشرة)?\s*[:：]\s*/, '').replace(/^\s*Problem\s+\d+\s*[:：.-]\s*/i, '').trim();
const stripFix = (s) => String(s || '').replace(/^\s*(الحل|الحلول)\s*[:：]\s*/, '').replace(/^\s*Fix(es)?\s*[:：]\s*/i, '').trim();

export function buildFaultBody(parsed, S) {
  const blocks = [];
  let n = 0;
  for (const p of parsed.problems.slice(0, 20)) {
    const cause = stripTitle(p.cause);
    const fix = stripFix(p.fix);
    if (!cause && !fix) continue;
    n++;
    blocks.push(S.problemTitle(n) + ' ' + cause + '\n' + S.fixLabel + ' ' + fix);
  }
  return blocks.join('\n\n');
}

export function buildFeatureBody(parsed) {
  const parts = [...parsed.free];
  for (const p of parsed.problems) {
    const t = [stripTitle(p.cause), stripFix(p.fix)].filter(Boolean).join('\n');
    if (t) parts.push(t);
  }
  return parts.join('\n');
}

export function primaryFromParsed(parsed, hash36, normKey) {
  const p = parsed.problems[0];
  if (!p) return null;
  const cause = stripTitle(p.cause).replace(/\s+/g, ' ');
  const fix = stripFix(p.fix).replace(/\s+/g, ' ');
  if (!cause || !fix) return null;
  return { id: hash36(normKey(cause).slice(0, 50)), s: ('المشكلة: ' + cause + ' | الحل: ' + fix).slice(0, 280) };
}

