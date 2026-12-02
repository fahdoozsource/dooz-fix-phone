// العقد الموحد بين الوكلاء: كل وكيل يستلم ctx ويرجّع { status, agent, data }.
// الوكيل بيقرا من ctx ومابيعدّلوش.

export const STATUS = Object.freeze({ OK: 'ok', ERROR: 'error' });

export const ok = (agent, data = null) => ({ status: STATUS.OK, agent, data });

export const fail = (agent, data = null) => ({ status: STATUS.ERROR, agent, data });

// نسخة للقراءة فقط (تجميد سطحي) من غير ما نلمس الكائن الأصلي
export const makeCtx = (fields = {}) => Object.freeze({ ...fields });

// تشغيل وكيل جوه try/catch: لو وقع أو رجّع شكل غلط، الخطأ يتعزل ومايوقعش الباقي
export async function runAgent(agent, fn, ctx) {
  try {
    const r = await fn(ctx);
    if (!r || (r.status !== STATUS.OK && r.status !== STATUS.ERROR)) {
      console.log('[' + agent + '] bad result shape');
      return fail(agent, { message: 'bad result shape' });
    }
    return r;
  } catch (e) {
    const message = String((e && e.message) || e);
    console.log('[' + agent + '] error:', message);
    return fail(agent, { message });
  }
}
