// اختبارات السيو: اتساق metadata + ممنوع cloaking + وكيل السيو منفرد ويعمل معزول.
// فحص حقايق ثابتة على الملفات (بدون شبكة) — أي معاملة خاصة بالبوتات أو وعد بفهرسة = فشل.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const html = readFileSync('public/index.html', 'utf8');
const i18n = readFileSync('public/i18n.js', 'utf8');
const seo = readFileSync('src/seo.js', 'utf8');
const agent = readFileSync('src/agents/seo-agent.js', 'utf8');
const worker = readFileSync('worker.js', 'utf8');
const weekly = readFileSync('src/weekly.js', 'utf8');

const INDEXNOW_KEY = 'b7d94e2a5c8143f0a6e2d9c3b8f51a47';

test('ممنوع cloaking: مفيش كشف بوتات أو معاملة خاصة بـGooglebot في i18n', () => {
  assert.ok(!/bot\|crawl\|spider/i.test(i18n), 'bot-sniffing regex must stay removed');
  assert.ok(!i18n.includes('navigator.userAgent'), 'no user-agent sniffing');
  assert.ok(i18n.includes("lang = 'ar'"), 'default language must be Arabic for everyone');
});

test('وضع EN بترجم الـ metadata كامل (description + og + JSON-LD) — مفيش عنوان إنجليزي مع وصف عربي', () => {
  assert.ok(i18n.includes('syncEnMeta'), 'EN metadata sync function missing');
  for (const sel of ['meta[name="description"]', 'og:title', 'og:description', 'og:locale', 'ld+json']) {
    assert.ok(i18n.includes(sel), `EN sync must cover ${sel}`);
  }
  assert.ok(i18n.includes('inLanguage'), 'JSON-LD inLanguage must flip to en');
});

test('الأساسيات العربية سليمة: lang/dir/og متسقة + canonical بيحقنه الـ Worker', () => {
  assert.ok(html.includes('<html lang="ar" dir="rtl"'));
  assert.ok(html.includes('og:locale" content="ar_EG"'));
  assert.ok(seo.includes('rel="canonical"'), 'canonical must be injected by the Worker (src/seo.js)');
});

test('sitemap فيه lastmod حقيقي و robots يقفل /api/', () => {
  assert.ok(seo.includes('<lastmod>'), 'sitemap must carry <lastmod>');
  assert.ok(/Disallow: \/api\//.test(seo), 'robots must keep blocking /api/');
  assert.ok(!/Allow: \/api\//.test(seo), '/api/ must never be opened for indexing');
});

test('وكيل السيو موجود كملف منفرد: مهمة + خبرة + خريطة نية بحث + مدقق يرفض وعود الفهرسة', () => {
  assert.ok(agent.includes('SEO_EXPERTISE'), 'agent must carry its own expertise');
  assert.ok(agent.includes('PHONE_INTENT'), 'agent must map all phone-relevant search intent');
  assert.ok(agent.includes('validateSeoReport'), 'agent must validate model output');
  for (const banned of ['مضمون', 'guaranteed']) {
    assert.ok(agent.includes(`'${banned}'`) || agent.includes(banned), `validator must ban: ${banned}`);
  }
  // الوكيل منفرد: تحميله ديناميكي معزول في كل مكان (أي عطل فيه ميقعش الموقع)
  assert.ok(worker.includes("import('./src/agents/seo-agent.js')"), 'worker must load agent dynamically');
  assert.ok(weekly.includes("import('./agents/seo-agent.js')"), 'weekly cron must load agent dynamically');
});

test('إعلام محركات البحث: ملف مفتاح IndexNow عام على الموقع ومتطابق مع الوكيل', () => {
  assert.ok(agent.includes('indexnow'), 'agent must ping IndexNow');
  const keyFile = `public/${INDEXNOW_KEY}.txt`;
  assert.ok(existsSync(keyFile), 'IndexNow key file must exist at public/<key>.txt');
  assert.equal(readFileSync(keyFile, 'utf8').trim(), INDEXNOW_KEY, 'key file content must equal the key');
});

test('راوت تقرير السيو: لصاحب الموقع بس', () => {
  assert.ok(worker.includes("'/api/seo/report'"), 'SEO report route must exist');
  assert.ok(worker.includes('isOwnerRequest'), 'SEO report route must be owner-gated');
});
