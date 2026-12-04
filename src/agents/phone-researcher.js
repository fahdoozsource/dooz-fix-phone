// ياسين، باحث الهواتف: بيجهّز ملفات الموديلات المنتشرة مسبقًا في المهمة الأسبوعية،
// فأول عميل عليها ياخد رد أسرع وبنفس الدقة. بيبحث في 4 موديلات بس كل مرة عشان الحصة المجانية.
import { ok } from '../core/contract.js';
import { loadProfile, researchProfile } from '../profile.js';

const PER_RUN = 4;

export const POPULAR = [
  ['Samsung', 'Galaxy A15'], ['Samsung', 'Galaxy A16'], ['Samsung', 'Galaxy A05'], ['Samsung', 'Galaxy A55'],
  ['Samsung', 'Galaxy A54'], ['Samsung', 'Galaxy A35'], ['Samsung', 'Galaxy A25'], ['Samsung', 'Galaxy A06'],
  ['Apple iPhone', 'iPhone 11'], ['Apple iPhone', 'iPhone 12'], ['Apple iPhone', 'iPhone 13'], ['Apple iPhone', 'iPhone 14'],
  ['Xiaomi', 'Redmi Note 13'], ['Xiaomi', 'Redmi Note 12'], ['Xiaomi', 'Redmi 13C'], ['Oppo', 'Reno 11'],
  ['Realme', 'Realme C55'], ['Realme', 'Realme C67'], ['Infinix', 'Hot 40 Pro'], ['Tecno', 'Spark 20']
];

export async function researchPopular({ env }) {
  const done = [];
  if (!env.GEMINI_API_KEY || !env.FEEDBACK) return ok('phoneResearcher', { done });
  let tried = 0;
  for (const [brand, model] of POPULAR) {
    if (tried >= PER_RUN) break;
    if ((await loadProfile(env, brand, model)).state !== 'miss') continue;
    tried++;
    if (await researchProfile(env, env.GEMINI_API_KEY, Date.now(), brand, model)) done.push(model);
  }
  return ok('phoneResearcher', { done });
}
