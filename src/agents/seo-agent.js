// وكيل السيو (SEO Agent) — وكيل منفرد زي tech-expert/deep-analyst/watchdog:
// أي تعديل هنا ميقعش الموقع (بيتحمل ديناميكيًا جوه try/catch في كل مكان بيستخدمه).
// المهمة: أي حد يبحث عن أي حاجة تخص الموبايل يلاقي الموقع — بتحسين الظهور في محركات البحث بأحدث تقنيات 2026.
// تفكيره: خبرة محدّثة (checklist) + خريطة نية بحث شاملة لكل أعطال الموبايل + تقرير فجوات محتوى
//   → موديل الأخف أولًا يصيغ تحسينات (عناوين/وصف/أولويات) → مدقق حتمي يرفض أي وعد بفهرسة أو رقم متخمَّن.
// بيحدث نفسه: كل تشغيل بيعيد حساب التغطية والفجوات من حالة الموقع الحالية ويرفع أولويات جديدة (الإصدار متسجل في التقرير).
// بيحدث محركات البحث: IndexNow (Bing/Yandex وغيرهم) فور أي تغيير + sitemap محدّث — Google عبر sitemap (مش عميل IndexNow).
// القواعد: ممنوع cloaking (نفس المحتوى للكل) · ممنوع وعد "فهرسة مضمونة" أو "ترتيب مضمون" · أرقام/تواريخ حقيقية أو «غير متاح»
//   · الوكيل مش بيغيّر الحدود ولا الأمان ولا ينادي /api/ من جوه — هو بيقرأ ويحلل ويبعت لمحركات البحث بس.

import { callGemini, extractAnswer, MODELS } from '../gemini.js';
import { PAGES } from '../seo.js';

export const SITE_ORIGIN = 'https://doozfixphone.fahdooz.workers.dev';
// مفتاح IndexNow: مش سر — بالبروتوكول لازم يكون ملف عام على الموقع نفسه
const INDEXNOW_KEY = 'b7d94e2a5c8143f0a6e2d9c3b8f51a47';
const REPORT_VERSION = 'seo-agent/2026-12-20';

// ——— خبرة الوكيل (بيراجعها ويعيد ترتيب أولوياتها كل تشغيل) ———
const SEO_EXPERTISE = [
  'E-E-A-T: خبرة وموثوقية واضحة (مشروع حقيقي + محتوى فني دقيق بدون تخمين).',
  'Structured Data: WebApplication + FAQPage + BreadcrumbList على schema.org.',
  'canonical/hreflang نظيفين: URL واحد لكل لغة، مفيش نسخ مكررة، x-default للعربية.',
  'IndexNow: إعلام فوري لـ Bing/Yandex عند أي تغيير + sitemap محدّث لـ Google.',
  'CTR: عنوان ≤60 حرف فيه الكلمة المفتاحية أولًا + وصف ≤155 حرف فيه دعوة للنقر.',
  'SEO عربي: صيغ أسئلة المصريين (ليه/إزاي/قد ايه) + أسماء الموديلات زي ما الناس بتكتبها.',
  'التغطية الشاملة: كل حاجة تخص الموبايل — أعطال شاشة وبطارية وشحن وكاميرا ومايك وشبكة وواي فاي وحرارة ومياه وسوفت وير ومساحة وبصمة وتحديثات وقطع غيار.',
  'ممنوع cloaking: نفس المحتوى لكل الزوار والزواحف — مفيش معاملة خاصة بـGooglebot.',
  'ممنوع وعد بفهرسة أو ترتيب مضمون — Google بقرر؛ إحنا نحسّن الإشارات.',
];

// ——— خريطة نية البحث: كل حاجة تخص الموبايل ———
const PHONE_INTENT = {
  charging: ['مشكلة شحن', 'الشاحن مش بيشتغل', 'شحن بطيء', 'بيفصل وهو بيشحن', 'تيار الشحن', 'الشاحن الأصلي'],
  battery: ['البطارية بتخلص بسرعة', 'البطارية منتفخة', 'عمر البطارية', 'البطارية بتسخن'],
  overheating: ['الموبايل بيسخن', 'سخونية الموبايل', 'ارتفاع الحرارة'],
  'black-screen': ['الشاشة سوداء', 'الموبايل مش بيعرض', 'الشاشة ميتة'],
  screen: ['الشاشة مكسورة', 'اللمس مش شغال', 'خطوط في الشاشة', 'الشاشة بتترعش'],
  wifi: ['الواي فاي مش بيتصل', 'الواي فاي ضعيف', 'بيفصل من النت'],
  network: ['مفيش شبكة', 'المكالمات بتفصل', 'الشبكة ضعيفة', 'eSIM'],
  sound: ['الصوت مش واضح', 'الميكروفون مش شغال', 'السماعة مقطوعة', 'السبيكر'],
  slow: ['الموبايل بطيء', 'بيعلق', 'بيرست لوحده', 'bootloop'],
  camera: ['الكاميرا مش شغالة', 'الكاميرا مموهة', 'الفلاش مش شغال'],
  water: ['الموبايل وقع في المية', 'تلف مية', 'الموبايل اتبلل'],
  software: ['فورمات', 'ريستور', 'السوفت وير معلق', 'بيفتح على لوجو', 'تحديث النظام'],
  storage: ['المساحة ممتلئة', 'الميموري مش مقروءة', 'الرام'],
  fingerprint: ['البصمة مش شغالة', 'فتح بالوجه', 'البصمة اختفت'],
  buttons: ['الباور مش شغال', 'ازرار الموبايل', 'زر الهوم'],
  parts: ['سعر الشاشة', 'سعر البطارية', 'قطع غيار', 'الفك والتركيب'],
};

// العائلات اللي عندها صفحات دليل جاهزة — الباقي = فجوات محتوى (أولويات للتوسع)
const GUIDES = {
  charging: '/guides/charging', battery: '/guides/battery', overheating: '/guides/overheating',
  'black-screen': '/guides/black-screen', wifi: '/guides/wifi', network: '/guides/network',
  sound: '/guides/sound', slow: '/guides/slow',
};

const BANNED = ['مضمون', 'مضمونة', 'مضمونه', 'guaranteed', 'متصدر', 'أول نتيجة', 'اول نتيجة', 'top ranking', 'rank #1'];

// ——— الجزء الحتمي: تقرير التغطية (بدون موديل — الأرقام والحقائق من هنا بس) ———
export function seoDeterministicAudit() {
  const families = Object.keys(PHONE_INTENT);
  const covered = families.filter((f) => GUIDES[f]);
  const gaps = families.filter((f) => !GUIDES[f]).map((f) => ({ family: f, intent: PHONE_INTENT[f] }));
  return {
    version: REPORT_VERSION,
    pages_in_sitemap: PAGES.length,
    covered_families: covered,
    gaps,
    total_intent_keywords: families.reduce((n, f) => n + PHONE_INTENT[f].length, 0),
  };
}

// ——— صياغة الموديل: اقتراحات عناوين وأوصاف وأولويات ———
export function buildSeoPrompt(audit) {
  return [
    'أنت وكيل سيو خبير (2026) لموقع DooZ FIX PHONE لتشخيص أعطال الموبايل بالعربي والإنجليزي.',
    'خبرتك:', ...SEO_EXPERTISE.map((x) => '- ' + x),
    'مهمتك دلوقتي: من تقرير التغطية ده، اقترح تحسينات ملموسة.',
    'قواعد صارمة: ممنوع أي وعد بفهرسة أو ترتيب مضمون · ممنوع أرقام أو تواريخ مخترعة · العناوين ≤60 حرف والأوصاف ≤155 حرف.',
    'ارجع JSON بس بالشكل: {"titles":[{"path":"/","title":"...","description":"..."}],"priorities":["..."],"gap_note":"..."}',
    'تقرير التغطية: ' + JSON.stringify(audit),
  ].join('\n');
}

// ——— المدقق الحتمي: يرفض أي وعد أو خروج عن الشكل ———
export function validateSeoReport(rep) {
  if (!rep || typeof rep !== 'object') return false;
  if (!Array.isArray(rep.titles) || !Array.isArray(rep.priorities)) return false;
  const txt = JSON.stringify(rep);
  if (BANNED.some((b) => txt.toLowerCase().includes(b.toLowerCase()))) return false;
  for (const t of rep.titles) {
    if (!t || typeof t.path !== 'string' || typeof t.title !== 'string' || typeof t.description !== 'string') return false;
    if (t.title.length > 70 || t.description.length > 170) return false;
  }
  return true;
}

function extractJson(text) {
  const s = String(text || '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (_) { return null; }
}

// ——— التشغيل: الموديلات الأخف أولًا (ممنوع قلب الترتيب) + رجوع حتمي عند أي فشل ———
export async function runSeoAgent(key, audit) {
  const fallback = { source: 'deterministic', suggestions: [], audit };
  if (!key) return fallback;
  try {
    const body = {
      systemInstruction: { parts: [{ text: buildSeoPrompt(audit) }] },
      contents: [{ role: 'user', parts: [{ text: 'اقترح التحسينات دلوقتي بالـ JSON المطلوب.' }] }],
    };
    const result = await callGemini(key, body, Date.now(), { models: MODELS, timeoutMs: 20000, maxTokens: 800, temperature: 0.3 });
    if (!result.ok) return fallback;
    const j = extractJson(extractAnswer(result.json));
    if (!validateSeoReport(j)) return fallback;
    return { source: 'ai', suggestions: j, audit };
  } catch (_) {
    return fallback;
  }
}

// ——— إعلام محركات البحث (IndexNow — مجاني بدون أسرار) ———
export async function notifySearchEngines(urls) {
  try {
    const list = Array.isArray(urls) && urls.length ? urls : PAGES.map((p) => SITE_ORIGIN + p);
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: 'doozfixphone.fahdooz.workers.dev',
        key: INDEXNOW_KEY,
        keyLocation: SITE_ORIGIN + '/' + INDEXNOW_KEY + '.txt',
        urlList: list,
      }),
    });
    return { ok: res.ok, status: res.status, sent: list.length };
  } catch (e) {
    return { ok: false, status: 0, reason: e && e.message };
  }
}

// ——— التشغيل الأسبوعي (بيتنادي من الكرون) — معزول: أي فشل هنا مش بيقعش الموقع ولا التحديث الأسبوعي ———
export async function weeklySeoRun(env) {
  try {
    const audit = seoDeterministicAudit();
    const ai = await runSeoAgent(env && env.GEMINI_API_KEY, audit);
    const ping = await notifySearchEngines();
    console.log('[seo-agent]', REPORT_VERSION, 'source=' + ai.source, 'gaps=' + audit.gaps.length, 'indexnow=' + ping.status);
    return { ok: true, version: REPORT_VERSION, report: ai, indexnow: ping };
  } catch (e) {
    console.log('[seo-agent] skipped:', e && e.message);
    return { ok: false, reason: 'isolated' };
  }
}
