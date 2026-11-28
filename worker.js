import { getPhoneInfo } from './netlify/functions/phone-data/index.js';

const MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
const MAX_USER_MESSAGES = 6;
const MAX_IMAGES = 5;
const WELCOME = 'وعليكم السلام ورحمة الله وبركاته، أهلًا بك في موقعنا الورشة دوز فيكس فون للاستشارة في مشاكل وأعطال الهواتف.';
const THANKS = 'الشكر لله، تحت أمرك.';
const FAREWELL = 'السلام عليكم ورحمة الله وبركاته.';

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function systemPrompt(d, first) {
  const info = getPhoneInfo(d.brand, d.model);
  return 'أنت فني صيانة هواتف مصري خبير. اكتب بعامية مصرية مبسطة وبإملاء سليم. ' +
    'ابدأ بالحل مباشرة بلا ترحيب أو مجاملة. ' +
    'الماركة: ' + d.brand + '. الموديل: ' + d.model +
    '. النظام: ' + (d.os || 'غير محدد') + '. العيب: ' + d.fault +
    '. وصف العميل: ' + (d.desc || 'لم يكتب') + '\n' + info + '\n' +
    (first
      ? 'هذا الرد الأول: اذكر الأسباب من الأرجح للأقل، ولكل سبب الحل بخطوات، ثم الحل النهائي، ثم اسأل سؤالًا واحدًا.'
      : 'هذا رد متابعة: اجعله من 3 إلى 6 أسطر، وسؤالًا واحدًا فقط عند الحاجة.') +
    ' لا تخترع معلومات، وإذا لم تكن متأكدًا فقل ذلك. التكلفة جملة واحدة في الآخر بالجنيه المصري برقم تقريبي.';
}

async function callGemini(key, body, model) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
    model + ':generateContent?key=' + encodeURIComponent(key);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function extract(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts.filter(p => !p.thought).map(p => p.text || '').join('').trim();
}

async function diagnose(request, env) {
  if (!env.GEMINI_API_KEY) return json({ error: 'مفتاح جيميناي غير مضاف' }, 500);

  let d;
  try { d = await request.json(); } catch { return json({ error: 'بيانات غير صحيحة' }, 400); }

  const messages = Array.isArray(d.messages) ? d.messages : [];
  const users = messages.filter(m => m && m.role === 'user');
  if (users.length > MAX_USER_MESSAGES) {
    return json({ answer: 'انتهت المحادثة.\n' + FAREWELL, ended: true });
  }
  if (users.filter(m => m.media && m.media.data).length > MAX_IMAGES) {
    return json({ answer: 'وصلت للحد الأقصى للصور.' });
  }

  const first = users.length <= 1;
  const ended = users.length >= MAX_USER_MESSAGES;

  const contents = messages.map(m => {
    const parts = [];
    if (m.text) parts.push({ text: String(m.text).slice(0, 2000) });
    if (m.media && m.media.data) {
      parts.push({ inlineData: { mimeType: m.media.mimeType || 'image/jpeg', data: m.media.data } });
    }
    if (!parts.length) parts.push({ text: ' ' });
    return { role: m.role === 'user' ? 'user' : 'model', parts };
  });

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt(d, first) }] },
    contents,
    generationConfig: { temperature: 0.3, maxOutputTokens: 1800 }
  };

  let last = null;
  for (const model of MODELS) {
    const r = await callGemini(env.GEMINI_API_KEY, body, model);
    if (r.ok) {
      let answer = extract(r.data) || 'لا توجد إجابة الآن، حاول مرة أخرى.';
      if (first) answer = WELCOME + '\n\n' + answer;
      if (ended) answer += '\n\n' + FAREWELL;
      return json({ answer, ended });
    }
    last = r;
    if (r.status !== 404 && r.status !== 429 && r.status < 500) break;
  }
  return json({ error: 'خطأ من جيميناي: ' + (last?.data?.error?.message || last?.status) }, 502);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/diagnose' && request.method === 'POST') {
      return diagnose(request, env);
    }
    return env.ASSETS.fetch(request);
  }
};
