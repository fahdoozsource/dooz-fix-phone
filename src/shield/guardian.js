// حارس الموقع: ترويسات أمان + رصد محاولات الاختراق + تدقيق ذاتي دوري.
// ما بيلمسش الحدود القائمة ولا المسارات القائمة — طبقة حماية إضافية فوق كل حاجة.
import { appendAudit } from './store.js';

// ترويسات أمان لكل الردود (موقع + API) — صارمة على صفحة الشيلد
const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin'
};
const SHIELD_CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
const API_CSP = "default-src 'none'; frame-ancestors 'none'";

export function withSecurityHeaders(res, pathname) {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(BASE_HEADERS)) if (!headers.has(k)) headers.set(k, v);
  if (pathname && pathname.startsWith('/api/')) {
    if (!headers.has('Content-Security-Policy')) headers.set('Content-Security-Policy', API_CSP);
  } else if (pathname && (pathname === '/shield' || pathname.startsWith('/shield/'))) {
    headers.set('Content-Security-Policy', SHIELD_CSP);
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

// أنماط هجمات واضحة في المدخلات — الرصد إجباري، والحجب للحالات القاطعة بس
const ATTACK_PATTERNS = [
  { re: /(\.\.\/|\.\.%2f|%2e%2e%2f)/i, key: 'path-traversal', block: true },
  { re: /<script[\s>]|javascript\s*:/i, key: 'xss-try', block: true },
  { re: /(union\s+select|or\s+1\s*=\s*1|';\s*drop\s+table)/i, key: 'sqli-try', block: true },
  { re: /\$\{jndi:|\/bin\/bash\s+-c|;\s*curl\s+http|;\s*wget\s+http/i, key: 'rce-try', block: true },
  { re: /(\/etc\/passwd|\/proc\/self\/environ|windows\\system32)/i, key: 'lfi-try', block: true },
  { re: /base64,\s*[A-Za-z0-9+\/=]{200,}/i, key: 'payload-blob', block: false },
  { re: /(sqlmap|nikto|nmap|acunetix|masscan|dirbuster)/i, key: 'scanner-ua', block: false }
];

export function screenRequest(request, bodyText) {
  const findings = [];
  let blocked = false;
  const checks = [request.url, bodyText || ''];
  const ua = request.headers.get('User-Agent') || '';
  checks.push(ua);
  for (const text of checks) {
    for (const p of ATTACK_PATTERNS) {
      if (p.re.test(text)) {
        findings.push({ key: p.key, block: p.block });
        if (p.block) blocked = true;
      }
    }
  }
  return { blocked, findings };
}

export async function auditRequest(request, env, extra) {
  try {
    const ip = request.headers.get('CF-Connecting-IP') || '?';
    await appendAudit(env, {
      ip: String(ip).slice(0, 60),
      path: String(new URL(request.url).pathname).slice(0, 120),
      ua: String(request.headers.get('User-Agent') || '').slice(0, 120),
      ...extra
    });
  } catch (_) { /* الرصد ما يوقعش أي طلب */ }
}

// التدقيق الذادي: فحص إعدادات الأمان والحدود — تقرير قابل للقياس (من غير كشف أسرار)
export async function selfAudit(env) {
  const checks = [];
  const ok = (name, pass, note) => checks.push({ name, pass: !!pass, note: String(note || '').slice(0, 160) });

  ok('GEMINI_API_KEY set', !!(env.GEMINI_API_KEY && String(env.GEMINI_API_KEY).trim()), 'مفتاح العقل متوفر');
  ok('APP_API_KEY set', !!(env.APP_API_KEY && String(env.APP_API_KEY).trim()), 'مفتاح الأبلكيشن متوفر');
  ok('FEEDBACK KV bound', !!env.FEEDBACK, 'تخزين الموقع متاح');
  ok('QUOTA DO bound', !!env.QUOTA, 'عدّاد الحدود الذري متاح');
  ok('ASSETS bound', !!env.ASSETS, 'ملفات الموقع متاحة');

  // الحدود الثابتة ما تتغيرش (الجزء الشهري منها من ملف watchdog)
  try {
    const w = await import('../agents/watchdog.js');
    ok('IP_DAILY=12 unchanged', w.IP_DAILY === 12, 'الحد اليومي كما هو');
  } catch (e) { ok('IP_DAILY=12 unchanged', false, String(e && e.message).slice(0, 100)); }
  try {
    const api = await import('../api.js');
    ok('MAX_JSON_BODY=8MB unchanged', api.MAX_JSON_BODY === 8 * 1024 * 1024, 'حد الجسم كما هو');
  } catch (e) { ok('MAX_JSON_BODY=8MB unchanged', false, String(e && e.message).slice(0, 100)); }

  const passed = checks.filter((c) => c.pass).length;
  return {
    ok: passed === checks.length,
    passed,
    total: checks.length,
    checks,
    at: Date.now()
  };
}
