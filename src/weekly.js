// التحديث الأسبوعي التلقائي (Cron): بيدوّر على الموبايلات الجديدة، يتأكد منها، يحفظ ملف لكل واحد،
// ويضيفها لقايمة الموقع تلقائيًا. بيبعتلك إيميل بالملخص.
// لو عايز موافقتك الأول: حط متغير AUTO_ADD_MODELS = off في Cloudflare، وهتتحفظ في pending بس.
import { callGemini, extractAnswer, MODELS } from "./gemini.js"
import { normKey, KV_TTL } from "./kb.js"
import { researchProfile } from "./profile.js"
import { sendMail } from "./mailer.js"
import { devName } from "./text.js"

const BRANDS = ['Samsung', 'Apple iPhone', 'Xiaomi', 'Redmi', 'Oppo', 'Realme', 'Huawei', 'Honor', 'Vivo', 'Infinix',
  'Tecno', 'Google Pixel', 'OnePlus', 'Motorola', 'Nokia', 'Sony', 'ZTE / Nubia', 'Lenovo', 'Itel', 'ASUS', 'Nothing'];
const MAX_NEW = 6;
const LIST_KEY = 'dyn:models';
const PENDING_KEY = 'dyn:pending';

function parseJson(text) {
  const m = String(text || '').match(/[\[{][\s\S]*[\]}]/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch (_) { return null; }
}

async function ask(KEY, prompt, tokens, fc) {
  const r = await callGemini(KEY, { contents: [{ role: 'user', parts: [{ text: prompt }] }] }, Date.now(), {
    models: MODELS, timeoutMs: 30000, maxTokens: tokens || 1200, temperature: 0.1, search: true, fc
  });
  return r.ok ? extractAnswer(r.json) : '';
}

async function readList(env, key) {
  try {
    const v = await env.FEEDBACK.get(key, 'json');
    return v && Array.isArray(v.items) ? v.items : [];
  } catch (_) { return []; }
}

async function discover(KEY, env) {
  const today = new Date().toISOString().slice(0, 10);
  const ym = today.slice(0, 7);
  const raw = await ask(KEY,
    'Today is ' + today + '. Search the web for smartphones officially released or announced in the last 60 days ' +
    'by these brands only: ' + BRANDS.join(', ') + '.\n' +
    'Return ONLY a JSON array (max 15 items) of objects like {"brand":"<exactly one of the brands above>","model":"<model name>","release":"YYYY-MM"}.\n' +
    'Write the model name in the same style as these examples: Samsung "Galaxy S25 Ultra", Apple iPhone "iPhone 16 Pro", ' +
    'Xiaomi "Xiaomi 15 Ultra", Redmi "Redmi Note 14 Pro", Oppo "Reno 13", Realme "Realme 14 Pro", Vivo "V50", Infinix "Note 50 Pro", Tecno "Camon 40", Google Pixel "Pixel 9". ' +
    'Include only phones you found in reliable sources. If you found none, return [].', 2000,
    { env, queries: ['new smartphones released ' + ym, 'newly announced phones launch this month ' + ym, 'upcoming and just launched smartphones ' + today.slice(0, 4)] });
  const arr = parseJson(raw);
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((x) => x && BRANDS.includes(x.brand) && typeof x.model === 'string' && x.model.trim().length >= 2)
    .map((x) => ({ brand: x.brand, model: x.model.trim().slice(0, 60), release: String(x.release || '').slice(0, 7) }));
}

async function confirm(KEY, c, env) {
  const raw = await ask(KEY,
    'Search the web and confirm that the phone "' + devName(c.brand, c.model) + '" is a real phone that was officially released or announced. ' +
    'Return ONLY JSON like {"exists":true,"year":2025}. If you cannot confirm it from reliable sources, return {"exists":false}.', 400,
    { env, queries: [devName(c.brand, c.model) + ' release date official announcement'] });
  const j = parseJson(raw);
  const year = j && +j.year;
  return !!(j && j.exists === true && year >= new Date().getFullYear() - 1);
}

export async function weeklyUpdate(env) {
  // وكيل السيو — معزول ديناميكيًا: أي عطل فيه مش بيقعش التحديث الأسبوعي ولا الموقع
  try {
    const { weeklySeoRun } = await import('./agents/seo-agent.js');
    await weeklySeoRun(env);
  } catch (e) { console.log('[weekly] seo-agent skipped:', e && e.message); }
  const KEY = env.GEMINI_API_KEY;
  if (!KEY || !env.FEEDBACK) return { ok: false, reason: 'config' };
  const auto = env.AUTO_ADD_MODELS !== 'off';
  const target = auto ? LIST_KEY : PENDING_KEY;

  const known = new Set((await readList(env, LIST_KEY)).concat(await readList(env, PENDING_KEY))
    .map((x) => normKey(x.brand + x.model)));
  const found = [];
  const candidates = (await discover(KEY, env)).filter((c) => !known.has(normKey(c.brand + c.model))).slice(0, MAX_NEW);

  for (const c of candidates) {
    if (await confirm(KEY, c, env)) {
      await researchProfile(env, KEY, Date.now(), c.brand, c.model); // يحفظ ملف الجهاز كمرجع
      found.push(c);
    }
  }

  if (found.length) {
    const items = (await readList(env, target)).concat(found.map((c) => ({ ...c, added: Date.now() }))).slice(-200);
    await env.FEEDBACK.put(target, JSON.stringify({ updated: Date.now(), items }), { expirationTtl: KV_TTL });
  }

  const body = found.length
    ? found.map((c) => '- ' + devName(c.brand, c.model) + ' (' + c.release + ')').join('\n')
    : 'مفيش موبايلات جديدة اتأكدنا منها الأسبوع ده.';
  await sendMail(env, '📱 التحديث الأسبوعي: ' + found.length + ' موبايل جديد',
    (auto ? 'اتضافت تلقائيًا للموقع:\n' : 'محفوظة في pending (محتاجة موافقتك):\n') + body);
  return { ok: true, found: found.length };
}

// قايمة الموبايلات الجديدة اللي بيقراها الموقع
export async function handleModels(env) {
  const items = env.FEEDBACK ? await readList(env, LIST_KEY) : [];
  return new Response(JSON.stringify({ items }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }
  });
}
