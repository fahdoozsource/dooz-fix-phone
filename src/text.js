// أدوات النص: تنظيف الرد، قاموس التصحيح، كشف النوايا، وبناء عناوين المشاكل بالكود.

const LATIN_OK = new Set([
  'ios', 'usb', 'sim', 'lcd', 'led', 'ic', 'dfu', 'frp', 'nfc', 'gps', 'otg',
  'sd', 'gb', 'tb', 'mah', 'ram', 'rom', 'cpu', 'gpu', 'pin', 'ssd', 'pc',
  'tv', 'id', 'vpn', 'apn', 'ime', 'imei', 'oled', 'wifi', 'wi-fi', 'type-c',
  'ui', 'one', 'miui', 'hyperos', 'coloros', 'oxygenos', 'realme', 'os', 'ota', 'adb', 'fastboot',
  'xos', 'hios', 'emui', 'harmonyos', 'magicos', 'funtouch', 'originos', 'itel', 'myos'
]);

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
    'اجره', 'اجرت', 'ادفع', 'هدفع', 'price', 'cost', 'how much'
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
    /(شكرا|متشكر|مشكور|تسلم|يسلمو|جزاك|بارك الله|ربنا يكرمك|الله يكرمك|كتر خيرك|الف شكر|ربنا يبارك|thanks|thank you|thx)/.test(norm);
  if (!hasThanks) return false;
  const hasMore = /[؟?]|(لسه|لكن|بس |مشكله|ازاي|ليه|هل |عندي|جربت|تاني|كمان)/.test(norm);
  const words = norm.split(/\s+/).filter(Boolean);
  return !hasMore && words.length <= 6;
}


export function detectSignal(text) {
  const n = normalizeAr(text);
  if (!n || n.length > 400) return null;
  if (/(كلامك غلط|ردك غلط|الحل غلط|المعلومه غلط|معلومه غلط|دي غلط|ده غلط|دا غلط|مش صح|مش صحيح|غير صحيح|مش دقيق|غلطان|الصح انه|الصح ان|الصحيح انه|تصحيح|صحح)/.test(n)) return 'correction';
  if (/(لسه|لسا|ماتحلت|ما اتحلت|مش اتحلت|مفيش فايده|مفيش فرق|نفس المشكله|برضو|برده|ما نفع|منفع|مش زبط|مازبط|مفيش تغيير)/.test(n)) return 'unsolved';
  if (/(اتحلت|اشتغل|زبطت|زبط|تمام الحمد|الحمد لله|نجح|اتصلح|رجعت تشتغل|بقت تمام)/.test(n)) return 'solved';
  return null;
}

/* ===== قاموس التصحيح (بند 6 و24): أخطاء متكررة وتوحيد التنوين ===== */
const AR = '\\u0621-\\u064A';
const DICT = [
  ['ممشكلة', 'مشكلة'], ['الممشكلة', 'المشكلة'], ['ممشاكل', 'مشاكل'], ['الممشاكل', 'المشاكل'],
  ['مشكله', 'مشكلة'], ['المشكله', 'المشكلة'], ['الشاشه', 'الشاشة'], ['شاشه', 'شاشة'],
  ['البطاريه', 'البطارية'], ['بطاريه', 'بطارية'], ['السماعه', 'السماعة'], ['سماعه', 'سماعة'],
  ['الكاميره', 'الكاميرا'], ['كاميره', 'كاميرا'], ['الشريحه', 'الشريحة'], ['شريحه', 'شريحة'],
  ['المصنعيه', 'المصنعية'], ['مصنعيه', 'مصنعية'], ['الفلاته', 'الفلاتة'], ['فلاته', 'فلاتة'],
  ['اللوحه', 'اللوحة'], ['لوحه', 'لوحة'], ['القطعه', 'القطعة'], ['قطعه', 'قطعة'],
  ['الحاله', 'الحالة'], ['حاله', 'حالة'], ['الخطوه', 'الخطوة'], ['خطوه', 'خطوة'],
  ['دقيقه', 'دقيقة'], ['ساعه', 'ساعة'], ['الاعدادات', 'الإعدادات'], ['اعدادات', 'إعدادات'],
  ['اعاده', 'إعادة'], ['اعادة', 'إعادة'], ['اذا', 'إذا'], ['الى', 'إلى'], ['لان', 'لأن'],
  ['انشاء الله', 'إن شاء الله'], ['ان شاء الله', 'إن شاء الله'], ['سوفتوير', 'السوفت وير'],
  ['هاردوير', 'الهارد وير'], ['الهاردوير', 'الهارد وير'], ['السوفتوير', 'السوفت وير'],
  ['مثلا', 'مثلًا'], ['غالبا', 'غالبًا'], ['دائما', 'دائمًا'], ['احيانا', 'أحيانًا'],
  ['اولا', 'أولًا'], ['ثانيا', 'ثانيًا'], ['ثالثا', 'ثالثًا'], ['اخيرا', 'أخيرًا'],
  ['ايضا', 'أيضًا'], ['فورا', 'فورًا'], ['تقريبا', 'تقريبًا'], ['نهائيا', 'نهائيًا'],
  ['خصوصا', 'خصوصًا'], ['جدا', 'جدًا'], ['تماما', 'تمامًا'],
  ['النسخه الاحتياطيه', 'النسخة الاحتياطية'], ['نسخه احتياطيه', 'نسخة احتياطية'],
  ['النسخه', 'النسخة'], ['نسخه', 'نسخة'], ['الاحتياطيه', 'الاحتياطية'], ['احتياطيه', 'احتياطية'],
  ['التحيه', 'التحية'], ['المحادثه', 'المحادثة'], ['الذاكره', 'الذاكرة'], ['الصوره', 'الصورة'], ['صوره', 'صورة']
].map(([bad, good]) => [
  new RegExp('(?<![' + AR + '\\u064B-\\u0652])' + bad + '(?![' + AR + '])', 'g'),
  good
]);

const DUP_WORD = /(^|\s)(في|من|على|إلى|عن|لو|أو|ده|دي|كده|مش|لسه)(\s+\2)+(?=\s|$)/g;

export function fixText(text) {
  let out = String(text || '');
  for (const [re, good] of DICT) out = out.replace(re, good);
  out = out
    .replace(/ا\u064B/g, '\u064Bا') // التنوين على الحرف اللي قبل الألف: غالبًا
    .replace(new RegExp('([' + AR + '])\\1{2,}', 'g'), '$1')
    .replace(DUP_WORD, '$1$2');
  return out;
}

const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\uFFFD\uE000-\uF8FF]/g;
const ODD_MARKS = /[\u0610-\u061A\u0653-\u065F\u0670\u06D6-\u06ED\u0640]/g;

// بند 23: تطبيع، وشيل التشكيل المتراكم والرموز الغريبة مع إبقاء التنوين العادي
export function sanitizeGlyphs(text) {
  return String(text || '')
    .normalize('NFC')
    .replace(/[\u00A0\u2000-\u200A\u202F]/g, ' ')
    .replace(CTRL, '')
    .replace(ODD_MARKS, '')
    .replace(/[\u064B-\u0652]{2,}/g, (run) => (run.length === 2 && run.includes('\u0651') ? run : run[0]));
}

export function cleanAnswer(text, brand, modelName, os) {
  const allowed = new Set(
    (brand + ' ' + modelName + ' ' + os).toLowerCase().split(/[^a-z0-9+\-]+/).filter(Boolean)
  );
  let out = sanitizeGlyphs(text)
    .replace(/[*#`]+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  out = out.replace(/[A-Za-z][A-Za-z0-9+\-]*/g, (tok) => {
    const low = tok.toLowerCase();
    if (allowed.has(low) || LATIN_OK.has(low) || /\d/.test(tok) || tok.length > 3) return tok;
    return '';
  });
  return fixText(out).replace(/ {2,}/g, ' ').trim();
}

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

const stripTitle = (s) => String(s || '').replace(/^\s*المشكل[ةه]\s+[^\s:：]+(\s+عشرة)?\s*[:：]\s*/, '').trim();
const stripFix = (s) => String(s || '').replace(/^\s*(الحل|الحلول)\s*[:：]\s*/, '').trim();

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

