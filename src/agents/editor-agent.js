// أ. هدى، المدقق: قاموس التصحيح وقواعد تنظيف الرد (من غير ذكاء اصطناعي).
import { ok } from '../core/contract.js';

const LATIN_OK = new Set([
  'ios', 'usb', 'sim', 'lcd', 'led', 'ic', 'dfu', 'frp', 'nfc', 'gps', 'otg',
  'sd', 'gb', 'tb', 'mah', 'ram', 'rom', 'cpu', 'gpu', 'pin', 'ssd', 'pc',
  'tv', 'id', 'vpn', 'apn', 'ime', 'imei', 'oled', 'wifi', 'wi-fi', 'type-c',
  'ui', 'one', 'miui', 'hyperos', 'coloros', 'oxygenos', 'realme', 'os', 'ota', 'adb', 'fastboot',
  'xos', 'hios', 'emui', 'harmonyos', 'magicos', 'funtouch', 'originos', 'itel', 'myos'
]);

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
  ['التحيه', 'التحية'], ['المحادثه', 'المحادثة'], ['الذاكره', 'الذاكرة'], ['الصوره', 'الصورة'], ['صوره', 'صورة'],
  ['قفلة', 'وصلة'], ['قفله', 'وصلة']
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
    .replace(DUP_WORD, '$1$2')
    .replace(/([تيا])در\u0651?س(?=\u0651?\s+(?:مطول|ضغط|على زر|علي زر|على الزر|زر))/g, '$1دوس');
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

// الفني ممنوع يذكر أسعار (الأسعار ليها وكيلها). أي مبلغ العميل نفسه ما كتبهوش بيتشال.
const latinDigits = (s) => String(s || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const NUM = '[0-9٠-٩][0-9٠-٩.,]*';
const MONEY = new RegExp('(?:(?:ب|بـ)?\\s*(?:حوالي|تقريبًا)\\s*|بـ\\s*)?(' + NUM + '(?:\\s*(?:-|إلى|الى|لـ|ل)\\s*' + NUM + ')?)\\s*(?:جنيهًا|جنيها|جنيهات|جنيه|ج\\.م|دولار|ريال)', 'g');

export function guardPrices(text, customerText) {
  const mine = new Set(latinDigits(customerText).replace(/,/g, '').match(/\d+/g) || []);
  return text.replace(MONEY, (m, nums) => {
    const found = latinDigits(nums).replace(/,/g, '').match(/\d+/g) || [];
    return found.every((n) => mine.has(n)) ? m : ' بسعر حسب السوق';
  }).replace(/ {2,}/g, ' ');
}

// الإنجليزي: تنظيف خفيف بس (من غير قاموس الإملاء العربي ولا شيل الكلمات اللاتينية القصيرة)
function cleanEnglish(text, customerText) {
  const mine = new Set(String(customerText || '').replace(/,/g, '').match(/\d+/g) || []);
  const MONEY_EN = /(?:\b(?:EGP|LE|USD)\s?|E£|£|\$)\s?([0-9][0-9.,]*)|\b([0-9][0-9.,]*)\s?(?:EGP|LE|USD|pounds?|dollars?|bucks)\b/gi;
  return String(text || '')
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B-\u200F\u202A-\u202E\uFEFF\uFFFD]/g, '')
    .replace(/[*#`]+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(MONEY_EN, (m, a, b) => {
      const n = String(a || b || '').replace(/,/g, '').match(/\d+/);
      return n && mine.has(n[0]) ? m : 'a market-dependent price';
    })
    .replace(/ {2,}/g, ' ')
    .trim();
}

export const editor = (ctx) => ok('editor', {
  answer: ctx.lang === 'en'
    ? cleanEnglish(ctx.raw, ctx.customerText)
    : guardPrices(cleanAnswer(ctx.raw, ctx.brand, ctx.modelName, ctx.os), ctx.customerText)
});
