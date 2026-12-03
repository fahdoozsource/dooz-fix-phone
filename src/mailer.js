// إرسال إيميل لصاحب الموقع (Gmail) عن طريق Resend.
// لازم تضيف سرّين في Cloudflare: RESEND_API_KEY و OWNER_EMAIL (إيميلك على Gmail).
// لو أي واحد فيهم ناقص، الدالة ما بتعملش حاجة ومفيش أي خطأ بيظهر للعميل.
const FROM = 'DOOZ FIX PHONE <onboarding@resend.dev>';

export async function sendMail(env, subject, text) {
  if (!env || !env.RESEND_API_KEY || !env.OWNER_EMAIL) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [env.OWNER_EMAIL], subject, text }),
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) {
      console.log('[mail] failed:', res.status);
      return false;
    }
    return true;
  } catch (e) {
    console.log('[mail] error:', e && e.message);
    return false;
  }
}

export const TITLES = {
  suggestion: '💡 اقتراح جديد للموقع',
  'missing-model': '📱 جهاز ناقص من القايمة',
  unsolved: '⚠️ مشكلة ماتحلتش مع عميل'
};

