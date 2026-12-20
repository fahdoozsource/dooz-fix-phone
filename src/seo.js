// تجهيز الموقع لمحركات البحث: robots.txt وsitemap.xml والروابط الكاملة (حسب دومين الموقع الحالي).

const text = (body, type) =>
  new Response(body, { headers: { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });

export const robotsTxt = (origin) =>
  text('User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ' + origin + '/sitemap.xml\n', 'text/plain');

// ملف إثبات ملكية الموقع في Google Search Console (ما يتشالش). بيترد من هنا عشان يرجع 200 من غير تحويل.
export const GOOGLE_VERIFY_PATH = '/googlee174a4bc68f7692d.html';
export const googleVerify = () => text('google-site-verification: googlee174a4bc68f7692d.html', 'text/html');

// تاريخ آخر تعديل محتوى حقيقي — لازم يتحدث مع أي تعديل محتوى (ممنوع تاريخ متخمَّن)
const LASTMOD = '2026-12-20';

export const PAGES = [
  '/',
  '/guides/',
  '/guides/charging',
  '/guides/battery',
  '/guides/overheating',
  '/guides/black-screen',
  '/guides/wifi',
  '/guides/network',
  '/guides/sound',
  '/guides/slow',
  '/privacy',
  '/en/guides/',
  '/en/guides/charging',
  '/en/guides/battery',
  '/en/guides/overheating',
  '/en/guides/black-screen',
  '/en/guides/wifi',
  '/en/guides/network',
  '/en/guides/sound',
  '/en/guides/slow',
];

export const sitemapXml = (origin) =>
  text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    PAGES.map((p) => '  <url><loc>' + origin + p + '</loc><lastmod>' + LASTMOD + '</lastmod></url>\n').join('') + '</urlset>\n', 'application/xml');

// بيضيف canonical ورابط صورة المشاركة للصفحة الرئيسية. لو حصل أي خطأ، الصفحة الأصلية بترجع زي ما هي.
export async function withSeoTags(request, env, origin) {
  const res = await env.ASSETS.fetch(request);
  if (res.status !== 200 || !(res.headers.get('Content-Type') || '').includes('text/html')) return res;
  const fallback = res.clone();
  try {
    const url = origin + '/';
    const tags = '<link rel="canonical" href="' + url + '">\n' +
      '<meta property="og:url" content="' + url + '">\n' +
      '<meta property="og:image" content="' + url + 'og-image.png">\n' +
      '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n';
    const html = (await res.text()).replace('</head>', () => tags + '</head>');
    const headers = new Headers(res.headers);
    headers.delete('Content-Length');
    headers.delete('ETag');
    return new Response(html, { status: 200, headers });
  } catch (e) {
    console.log('[seo] error:', e && e.message);
    return fallback;
  }
}
