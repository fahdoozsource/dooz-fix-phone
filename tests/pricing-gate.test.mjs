// بوابة الحقيقة للأسعار: رقم مش موجود في نتائج البحث = اختراع وميتنشرش — واستعلامات Firecrawl بالقطعة الصح.
// فحص حقايق ثابتة + وحدات محلية (بدون شبكة).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { verifyAgainstResearch } from '../src/prices.js';

const prices = readFileSync('src/prices.js', 'utf8');
const prompt = readFileSync('src/prompt.js', 'utf8');

test('بوابة الحقيقة: رقم مش في نتائج البحث = السطر بيتتشال', () => {
  const parsed = { parts: new Map([['شاشة', [{ type: 'أصلي', min: 1000, max: 2000 }]]]), soft: null, solder: null, fit: null, self: false };
  // البحث ما رجّعش الرقمين 1000/2000 خالص → اختراع → الرفض
  assert.equal(verifyAgainstResearch(parsed, 'الشاشة الأصلية سعرها 850 جنيه في موقع كذا'), null);
});

test('بوابة الحقيقة: رقم موجود في البحث + اسم القطعة مذكور = السطر يعدي', () => {
  const parsed = { parts: new Map([['بيت الشريحة', [{ type: 'أصلي', min: 1500, max: 3500 }]]]), soft: null, solder: null, fit: null, self: false };
  const found = 'بيت الشريحة | أصلي | 1500 إلى 3500 جنيه | example.com';
  const r = verifyAgainstResearch(parsed, found);
  assert.ok(r);
  assert.equal(r.parts.get('بيت الشريحة')[0].min, 1500);
});

test('بوابة الحقيقة: اسم القطعة مش موجود في البحث = السطر بيتتشال حتى لو الأرقام موجودة', () => {
  const parsed = { parts: new Map([['كاميرا', [{ type: 'أصلي', min: 100, max: 200 }]]]), soft: null, solder: null, fit: null, self: false };
  const found = 'الشاشة الأصلية سعرها من 100 إلى 200 جنيه';
  assert.equal(verifyAgainstResearch(parsed, found), null);
});

test('بوابة الحقيقة: الأرقام العربية والمفصول بفواصل بتعدي', () => {
  const parsed = { parts: new Map([['بطارية', [{ type: 'كوبي', min: 250, max: 400 }]]]), soft: null, solder: null, fit: null, self: false };
  const found = 'بطارية كوبي | 250-400 جنيه | site.com';
  assert.ok(verifyAgainstResearch(parsed, found));
});

test('استعلامات Firecrawl بالقطعة اللي نصح بها الفني — مش وصف العيب ولا نص السؤال', () => {
  assert.ok(prices.includes('pickPart'), 'part extraction helper missing');
  assert.ok(prices.includes('PART_SPECIFIC'), 'specific parts list missing');
  assert.ok(prices.includes("'سعر ' + part + ' ' + phoneName"), 'fc query must be part + device');
  assert.ok(!/queries:\s*\[\s*'سعر ' \+ \(ctx\.fault/.test(prices), 'old fault-based query must stay gone');
});

test('البحث بيفرق سعر القطعة عن سعر الصيانة', () => {
  assert.ok(prices.includes('وليس سعر إصلاح العطل في الورشة'), 'research must separate part price from repair price');
});

test('منع التكرار في ردود المتابعة مثبت في البرومبت', () => {
  assert.ok(prompt.includes('ممنوع تكرار أي حل أو وصف إجراء فني'), 'no-repeat rule missing');
  assert.ok(prompt.includes('خطوات العزل'), 'isolation-steps guidance missing');
});
