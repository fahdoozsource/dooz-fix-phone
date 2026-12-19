// اختبارات المهمة 2 (أسلوب الوكيل): src/prompt.js — الصدق في الهوية + توجيه الفحص المباشر.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildSystemPrompt } from '../src/prompt.js';

const base = { brand: 'Samsung', modelName: 'Galaxy A54', os: 'Android 14', fault: 'البطارية والشحن', desc: 'الموبايل مش بيشحن', staticInfo: '', profileText: '', kbText: '', lang: 'ar-eg' };

test('الصدق في الهوية: اعتراف بإن وكيل ذكاء اصطناعي + ممنوع ادّعاء خبرة شخصية', () => {
  const s = buildSystemPrompt({ ...base, isFirstReply: true });
  assert.ok(s.includes('وكيل تشخيص ذكاء اصطناعي'), 'must state it is an AI agent');
  assert.ok(s.includes('اعترف بصدق'), 'must confess honestly when asked');
  assert.ok(s.includes('ممنوع تدّعي إنك بني آدم'), 'must not claim to be human');
  assert.ok(!s.includes('لا تقل إنك ذكاء اصطناعي'), 'old lie rule must be gone');
  assert.ok(!s.includes('سنوات طويلة من الخبرة'), 'fake personal experience must be gone');
});

test('فشل الحلول → توجيه للفحص المباشر في التطبيق + زرار التحميل (ردود المتابعة)', () => {
  const s = buildSystemPrompt({ ...base, isFirstReply: false });
  assert.ok(s.includes('المباشر في التطبيق'), 'live-test handoff missing');
  assert.ok(s.includes('تحميل التطبيق'), 'download button mention missing');
});

test('الرد الأول فاضل بنفس الوسوم (بوابة صفر أخطاء ما اتأثرتش)', () => {
  const s = buildSystemPrompt({ ...base, isFirstReply: true });
  assert.ok(s.includes('نوع: عطل'));
  assert.ok(s.includes('س:') && s.includes('ح:'));
  assert.ok(s.includes('سؤال:'));
});

test('اللغة الإنجليزية: الـ override شغال والصدق يفضل', () => {
  const s = buildSystemPrompt({ ...base, isFirstReply: true, lang: 'en' });
  assert.ok(s.includes('LANGUAGE OVERRIDE'));
  assert.ok(s.includes('اعترف بصدق') || s.includes('confess') || s.includes('honest'), 'honesty must survive in EN mode');
});
