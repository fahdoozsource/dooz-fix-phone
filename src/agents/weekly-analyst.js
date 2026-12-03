// نور، السكرتيرة: بتجمع الاقتراحات والأجهزة الناقصة والمشاكل اللي ماتحلتش، وتبعت إيميل ملخص واحد كل أسبوع.
// من غير ذكاء اصطناعي. لو الإيميل ماتبعتش، نفس الرسائل بتدخل في ملخص الأسبوع اللي بعده.
import { ok, fail } from '../core/contract.js';
import { sendMail, TITLES } from '../mailer.js';

const LAST_KEY = 'digest:last';
const WEEK = 7 * 24 * 60 * 60 * 1000;
const MAX_ITEMS = 100;

async function listKeys(kv, prefix) {
  const names = [];
  let cursor;
  do {
    const page = await kv.list({ prefix, cursor });
    names.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return names;
}

// المفتاح شكله: type:timestamp-random
const timeOf = (name) => Number((name.split(':')[1] || '').split('-')[0]) || 0;

function formatEntry(e, i) {
  return [
    (i + 1) + ') ' + [e.brand, e.model].filter(Boolean).join(' '),
    e.message ? 'الرسالة: ' + e.message : '',
    e.contact ? 'وسيلة التواصل: ' + e.contact : '',
    e.conversation ? 'المحادثة:\n' + String(e.conversation).slice(0, 1500) : '',
    'الوقت: ' + new Date(e.at).toISOString()
  ].filter(Boolean).join('\n');
}

export async function weeklyDigest({ env }) {
  if (!env.FEEDBACK) return fail('weeklyAnalyst', { message: 'config' });
  const now = Date.now();
  const since = Number(await env.FEEDBACK.get(LAST_KEY)) || now - WEEK;

  const names = [];
  for (const type of Object.keys(TITLES)) names.push(...(await listKeys(env.FEEDBACK, type + ':')));
  const fresh = names.filter((n) => timeOf(n) > since).sort((a, b) => timeOf(a) - timeOf(b));
  const batch = fresh.slice(0, MAX_ITEMS);

  const entries = (await Promise.all(batch.map((n) => env.FEEDBACK.get(n, 'json')))).filter(Boolean);
  const sections = Object.keys(TITLES).map((type) => {
    const list = entries.filter((e) => e.type === type);
    return list.length ? '===== ' + TITLES[type] + ' (' + list.length + ') =====\n\n' + list.map(formatEntry).join('\n\n') : '';
  }).filter(Boolean);

  const rest = fresh.length - batch.length;
  const body = (sections.join('\n\n') || 'مفيش اقتراحات أو مشاكل جديدة الأسبوع ده.') +
    (rest ? '\n\nفيه ' + rest + ' رسالة كمان هتيجي في الملخص الجاي.' : '');
  const sent = await sendMail(env, '🗂️ الملخص الأسبوعي: ' + entries.length + ' رسالة', body);
  if (!sent) return fail('weeklyAnalyst', { message: 'mail not sent' });

  await env.FEEDBACK.put(LAST_KEY, String(rest ? timeOf(batch[batch.length - 1]) : now));
  return ok('weeklyAnalyst', { count: entries.length });
}
