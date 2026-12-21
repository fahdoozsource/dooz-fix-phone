// نقطة التحديثات الموحدة لكل المنتجات: الأبلكيشن + الشيلد + وكيل مايند سمارت بيستجوها دوريًا
// عشان يعرفوا على طول لو نزل تحديث جديد للموقع/العقل/الأبلكيشن — ويبعتوا رابط التحميل المباشر.
// ملاحظة أمانة: مفيش أي side-effect على مستوى الموديول (درس بناء Workers Builds — timers ممنوعة).
import { jsonResponse } from './api.js';

const CACHE_KEY = 'app:version_cache';
const CACHE_TTL = 30 * 60 * 1000; // كاش 30 دقيقة (طلب GitHub API واحد لكل نصف ساعة كحد أقصى)
const APK_URL = 'https://github.com/fahdoozsource/app-fix-phone/releases/download/apk-latest/DooZ-FIX-PHONE.apk';
const RELEASE_API = 'https://api.github.com/repos/fahdoozsource/app-fix-phone/releases/tags/apk-latest';

// معلومات العقل (تتحدّث يدويًا مع كل تحديث ذي معنى للمنتجات)
const BRAIN = {
  version: '2.1.0',
  updated_at: '2026-12-21',
  notes_ar: ['فحص APK بأي حجم', 'ترجمة البحوث عربي/إنجليزي حسب لغة الجهاز', 'نظام التحديثات الذاتي'],
  notes_en: ['APK scan for any size', 'Bilingual threat feed per device language', 'Self update-check system']
};

async function fetchLatestRelease() {
  const res = await fetch(RELEASE_API, {
    headers: { 'User-Agent': 'Dooz-Version-Check', Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(6000)
  });
  if (!res.ok) return null;
  return res.json();
}

export async function getVersionInfo(env) {
  let cached = null;
  try { cached = JSON.parse((await env.FEEDBACK.get(CACHE_KEY)) || 'null'); } catch (_) { cached = null; }
  if (!cached || Date.now() - Number(cached.at) > CACHE_TTL) {
    const release = await fetchLatestRelease().catch(() => null);
    cached = {
      at: Date.now(),
      release: release ? {
        name: String(release.name || release.tag_name || '').slice(0, 80),
        published_at: release.published_at || null,
        body: String(release.body || '').slice(0, 600),
        apk_url: (Array.isArray(release.assets) ? (release.assets.find((a) => /\.apk$/i.test(a.name)) || {}).browser_download_url : null) || APK_URL
      } : null
    };
    try { await env.FEEDBACK.put(CACHE_KEY, JSON.stringify(cached), { expirationTtl: 3600 }); } catch (_) { /* الكاش اختياري */ }
  }
  return {
    brain: BRAIN,
    app: {
      version: cached.release ? cached.release.name : null,
      publishedAt: cached.release ? cached.release.published_at : null,
      notes: cached.release ? cached.release.body : '',
      apkUrl: (cached.release && cached.release.apk_url) || APK_URL
    },
    checkedAt: Date.now()
  };
}

export async function handleVersion(env) {
  return jsonResponse(await getVersionInfo(env));
}
