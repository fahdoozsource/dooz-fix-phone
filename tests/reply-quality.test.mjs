// جودة الردود (طلب المالك 2026-12-21): لا تكرار للاسم، لا «معرفتش» للأسعار،
// لا جملة «جهاز تاني» على سؤال نفس الجهاز، ومصطلحات دقيقة.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { devName, firstUserText, hasPartWord, mentionsOtherBrand, isOtherDeviceReply, isOtherDeviceMisfire } from '../src/text.js';
import { parsePrices, verifyAgainstResearch, formatPrices, NO_SOURCE_NOTE, pickPart } from '../src/prices.js';
import { getStr } from '../src/strings.js';
import { fixText } from '../src/agents/editor-agent.js';

const S = getStr('ar-eg');

test('devName dedupes the brand like the site expects', () => {
  assert.equal(devName('Honor', 'Honor 8A'), 'Honor 8A');
  assert.equal(devName('Apple iPhone', 'iPhone 14 Pro Max'), 'iPhone 14 Pro Max');
  assert.equal(devName('Samsung', 'Galaxy S24'), 'Samsung Galaxy S24');
  assert.equal(devName('Google Pixel', 'Pixel 9'), 'Pixel 9');
  assert.equal(devName('ZTE / Nubia', 'Nubia Red Magic 10 Pro'), 'Nubia Red Magic 10 Pro');
  assert.equal(devName('Xiaomi', 'Poco F7'), 'Xiaomi Poco F7');
});

test('firstUserText (site template) has no duplicated brand in AR and EN', () => {
  const ar = firstUserText('Honor', 'Honor 8A', 'زرار الباور', 'التكه شغاله', 'ar-eg');
  assert.ok(ar.includes('معايا Honor 8A'), 'AR message must show Honor 8A once');
  assert.ok(!ar.includes('Honor Honor'), 'no Honor Honor duplication');
  const en = firstUserText('Apple iPhone', 'iPhone 14 Pro Max', 'Screen', '', 'en');
  assert.ok(en.includes('I have a iPhone 14 Pro Max'));
  assert.ok(!en.includes('iPhone iPhone') && !en.includes('Apple iPhone iPhone'));
});

test('same-device signals: part words and brand mentions', () => {
  assert.ok(hasPartWord('عاوز اعرف سعر فلاته الباور'));
  assert.ok(hasPartWord('هيكلف كام لو غيّرت الشاشة؟'));
  assert.ok(!hasPartWord('هيكلف كام؟'));
  assert.ok(mentionsOtherBrand('أسعار شاشة سامسونج S24', 'Honor'));
  assert.ok(!mentionsOtherBrand('عاوز اعرف سعر فلاته الباور', 'Honor'));
});

test('other-device guard: misfire on same-device question, pass on genuine other-device', () => {
  const otherReply = S.otherDevice;
  const u = (text) => ({ role: 'user', text });
  const b = (text) => ({ role: 'bot', text });
  // الغلط المبلغ عنه: سؤال عن قطعة في نفس الجهاز → الموديل رد بجملة الجهاز التاني
  assert.ok(isOtherDeviceMisfire(otherReply, [u('عاوز اعرف سعر فلاته الباور')], 'Honor', 'Honor 8A'));
  // الحقيقي: العميل بيسأل عن جهاز تاني بموديله (m51) → الجملة الثابتة صح
  assert.ok(!isOtherDeviceMisfire(otherReply, [u('عايز اعرف اسعار شاشه m51')], 'Honor', 'Honor 8A'));
  // حقيقي: ذكر ماركة تانية
  assert.ok(!isOtherDeviceMisfire(otherReply, [u('عايز اعرف اسعار شاشه سامسونج')], 'Honor', 'Honor 8A'));
  // متابعة مبهمة وسط حديث عن جهاز تاني → تفضل جهاز تاني
  assert.ok(!isOtherDeviceMisfire(otherReply, [u('هتكلف كام؟'), b(otherReply), u('دي أسعار أنهي شاشة؟')], 'Honor', 'Honor 8A'));
  // رد عادي → الحارس مش بيشتغل
  assert.ok(!isOtherDeviceMisfire('نوع: عطل', [u('عاوز اعرف سعر فلاته الباور')], 'Honor', 'Honor 8A'));
});

test('prices: part extraction knows فلاتة الباور', () => {
  assert.equal(pickPart(['عاوز اعرف سعر فلاته الباور']), 'فلاته الباور');
});

test('prices: truth gate keeps real numbers even with ال variance in the name', () => {
  const parsed = parsePrices('قطعة|فلاتة الباور|خلع|100|200\nمصدر|سوق');
  assert.ok(parsed && parsed.parts.size === 1);
  const kept = verifyAgainstResearch(parsed, 'فلاتة باور Honor 8A سعرها من 100 لـ 200 جنيه في السوق');
  assert.ok(kept, 'name «فلاتة الباور» must match found «فلاتة باور»');
  const dropped = verifyAgainstResearch(parsed, 'شاشة Honor 8A بسعر 100 و 200 جنيه');
  assert.equal(dropped, null, 'numbers without the named part must be rejected');
});

test('prices: no price = honest note, never «معرفتش»', () => {
  const out = formatPrices({ noPrice: true }, S);
  assert.ok(!String(out).includes('معرفتش'), 'the rejected phrase must never appear');
  assert.ok(String(out).includes('انزل اسأل فني') || out === NO_SOURCE_NOTE, 'honest fixed note expected');
  assert.ok(!('priceFail' in S) && !('priceMarket' in S) && !('priceApprox' in S), 'dead price strings removed');
});

test('editor dictionary fixes the confusing word قفلة', () => {
  assert.ok(!fixText('وهيعمل لها قفلة أو صيانة').includes('قفلة'));
  assert.ok(fixText('وهيعمل لها قفلة أو صيانة').includes('وصلة'));
});

test('prompt rules cover part-price = same device and ban vague terms', async () => {
  const { buildSystemPrompt } = await import('../src/prompt.js');
  const sys = buildSystemPrompt({ brand: 'Honor', modelName: 'Honor 8A', fault: 'زرار الباور', lang: 'ar-eg' });
  assert.ok(sys.includes('ذكر اسم قطعة غيار'), 'part/price = same-device rule must exist');
  assert.ok(sys.includes('قفلة'), 'the vague-term ban must mention قفلة');
});
