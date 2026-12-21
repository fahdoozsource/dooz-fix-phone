// مطابقة التطبيق↔الموقع (طلب المالك 2026-12-21): قوائم الهواتف والموديلات والاعطال وتحديد العطل
// لازم تبقى متطابقين بالظبط في الترتيب والمحتوى — أي اختلاف بين الطرفين بيكسر الاختبار ده.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const siteSrc = fs.readFileSync(new URL('../public/phones.js', import.meta.url), 'utf8');
const site = JSON.parse(
  vm.runInNewContext(siteSrc + '\n;JSON.stringify({PHONES, FAULT_CATEGORIES, POPUP_PHONES, POPUP_FAULT})', {}),
);
const appCatalogPath = new URL('../app-fix-phone/src/lib/deviceCatalog.ts', import.meta.url);
// الـclone بتاع الأبلكيشن اعتمادية شغل محلي بس (مش في git) — الاختبارات تتخطى بدل ما تقع من غيره
const appPresent = fs.existsSync(appCatalogPath);
const appCatalog = appPresent ? fs.readFileSync(appCatalogPath, 'utf8') : '';
const ptest = (name, fn) => test(name, { skip: appPresent ? false : 'app-fix-phone checkout not present (local dev dependency)' }, fn);
// التصميم الجديد للتطبيق نقل ترجمات العيوب إلى strings.ts (FAULT_TEXT)؛ القديم كان في i18n.ts (FAULT_I18N)
const appI18nPath = new URL('../app-fix-phone/src/lib/i18n.ts', import.meta.url);
const appStringsPath = new URL('../app-fix-phone/src/lib/strings.ts', import.meta.url);
const useI18n = fs.existsSync(appI18nPath);
// لو الـclone مش موجود (أو الملفين مفقودين) الاختبارات بتتخطى — ما نقعش من قراية ملف ناقص
const appI18n = useI18n || fs.existsSync(appStringsPath) ? fs.readFileSync(useI18n ? appI18nPath : appStringsPath, 'utf8') : '';
const siteI18n = fs.readFileSync(new URL('../public/i18n.js', import.meta.url), 'utf8');

const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";

function parseAppCatalog() {
  const brands = [];
  const brandRe = /\{\s*brand: '((?:[^'\\]|\\.)*)',\s*models: \[([\s\S]*?)\]\s*,?\s*\}/g;
  let m;
  while ((m = brandRe.exec(appCatalog))) {
    const models = [...m[2].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((x) => x[1].replace(/\\'/g, "'"));
    brands.push({ brand: m[1].replace(/\\'/g, "'"), models });
  }
  const cats = [];
  const catRe = /category: '((?:[^'\\]|\\.)*)',\s*presets: \[([\s\S]*?)\]/g;
  while ((m = catRe.exec(appCatalog))) {
    const presets = [...m[2].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((x) => x[1].replace(/\\'/g, "'"));
    cats.push({ category: m[1].replace(/\\'/g, "'"), presets });
  }
  return { brands, cats };
}

const app = parseAppCatalog();

ptest('parity: brand order and content match the site (PHONES keys, Other last)', () => {
  const siteBrands = Object.keys(site.PHONES);
  const appBrands = app.brands.map((b) => b.brand);
  assert.deepEqual(appBrands.slice(0, siteBrands.length), siteBrands, 'brand order must match Object.keys(PHONES)');
  assert.equal(appBrands[appBrands.length - 1], 'Other', 'Other/مش لاقي جهازك must stay last');
});

ptest('parity: models per brand are identical (same list, same order)', () => {
  for (const [brand, models] of Object.entries(site.PHONES)) {
    const entry = app.brands.find((b) => b.brand === brand);
    assert.ok(entry, `app catalog must include brand ${brand}`);
    assert.deepEqual(entry.models, models, `models of ${brand} must match the site exactly (order included)`);
  }
});

ptest('parity: fault categories order and content match the site', () => {
  const siteCats = Object.keys(site.FAULT_CATEGORIES);
  assert.deepEqual(app.cats.map((c) => c.category), siteCats, 'fault category order must match');
  for (const cat of siteCats) {
    const entry = app.cats.find((c) => c.category === cat);
    assert.deepEqual(entry.presets, site.FAULT_CATEGORIES[cat], `faults of «${cat}» must match the site exactly`);
  }
});

ptest('parity: pop-up camera fault data matches the site', () => {
  assert.ok(appCatalog.includes(site.POPUP_FAULT), 'POPUP_FAULT must exist in the app catalog');
  for (const [brand, models] of Object.entries(site.POPUP_PHONES)) {
    const m = appCatalog.match(new RegExp("'" + brand.replace(/[/\\]/g, '\\$&') + "': \\[([\\s\\S]*?)\\]"));
    assert.ok(m, `POPUP_PHONES must include ${brand}`);
    const appModels = [...m[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((x) => x[1]);
    assert.deepEqual(appModels, models, `popup models of ${brand} must match the site`);
  }
});

ptest('parity: app AR presets come from the site verbatim; EN labels follow the site translation map', () => {
  const arBlock = useI18n
    ? appI18n.slice(appI18n.indexOf('  ar: {'), appI18n.indexOf('  en: {'))
    : appI18n;
  const siteCats = Object.keys(site.FAULT_CATEGORIES);
  assert.equal(siteCats.length, 12, 'the site has 12 fault categories');
  for (const cat of siteCats) {
    if (useI18n) {
      assert.ok(arBlock.includes(q(cat) + ': {'), `ar FAULT_I18N must include ${cat}`);
    } else {
      assert.ok(arBlock.includes(q(cat) + ':') || arBlock.includes(JSON.stringify(cat) + ':'), `FAULT_TEXT/strings must include ${cat}`);
    }
    for (const f of site.FAULT_CATEGORIES[cat]) {
      assert.ok(arBlock.includes(q(f)) || arBlock.includes(JSON.stringify(f)), `ar presets must include «${f}»`);
    }
  }
  const tr = {};
  for (const m of siteI18n.matchAll(/"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) {
    tr[m[1].replace(/\\"/g, '"')] = m[2].replace(/\\"/g, '"');
  }
  for (const cat of siteCats) {
    if (tr[cat]) assert.ok(appI18n.includes(q(tr[cat])) || appI18n.includes(JSON.stringify(tr[cat])), `EN label for «${cat}» must be the site translation`);
  }
  if (!useI18n) {
    // strings.ts layout: every fault string must have an EN translation entry
    const mapBlock = appI18n.slice(appI18n.indexOf('FAULT_TEXT'));
    for (const cat of siteCats) {
      for (const f of [cat, ...site.FAULT_CATEGORIES[cat]]) {
        assert.ok(mapBlock.includes(JSON.stringify(f)), `FAULT_TEXT must translate «${f}»`);
      }
    }
    assert.ok(mapBlock.includes(JSON.stringify(site.POPUP_FAULT)), 'FAULT_TEXT must translate POPUP_FAULT');
  }
});

ptest('parity: app display helper never repeats the brand (Honor 8A not Honor Honor 8A)', () => {
  assert.ok(appCatalog.includes('export function deviceDisplay'), 'deviceDisplay must exist');
  assert.ok(/words\.some\(\(w\) => ml\.includes\(w\)\)/.test(appCatalog), 'deviceDisplay must dedupe brand words');
});
