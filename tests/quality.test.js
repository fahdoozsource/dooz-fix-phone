// اختبارات بوابة صفر أخطاء: src/agents/tech-expert.js (needsRepair)
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { needsRepair } from '../src/agents/tech-expert.js';

const VALID_FIRST =
  'نوع: عطل\n' +
  'س: ضعف في كونكتور الشحن بعد سقوط الجهاز.\n' +
  'ح: تنظيف المنفذ وفحص الفلاتة عند الفني.\n' +
  '\n' +
  'س: بطارية تالفة.\n' +
  'ح: تغيير البطارية.\n' +
  'سؤال: هل وقع الجهاز قبل المشكلة؟';

test('needsRepair: الرد الفاضي دايمًا محتاج إصلاح', () => {
  assert.equal(needsRepair('', false, true), true);
  assert.equal(needsRepair('   ', false, true), true);
  assert.equal(needsRepair(null, false, false), true);
});

test('needsRepair: رد أول للعطل مكتمل الوسوم ما يحتاجش', () => {
  assert.equal(needsRepair(VALID_FIRST, false, true), false);
});

test('needsRepair: رد أول للعطل من غير س/ح محتاج إصلاح', () => {
  assert.equal(needsRepair('الجهاز فيه مشكلة في الشاشة، روح لفني.', false, true), true);
  assert.equal(needsRepair('نوع: عطل\nس: سبب بدون حل.', false, true), true);
});

test('needsRepair: رد المتابعة غير الفاضي ما يحتاجش إصلاح', () => {
  assert.equal(needsRepair('ده ضعف في كونكتور الشحن، نظّفه عند الفني.', false, false), false);
});

test('needsRepair: رد الميزة لازم يكون فيه شرح حقيقي', () => {
  assert.equal(needsRepair('من الإعدادات ثم البطارية ثم حدود الاستخدام، وفعّل الخيار ده.', true, true), false);
  assert.equal(needsRepair('تمام', true, true), true);
});
