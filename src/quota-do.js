// العدّاد اليومي الذري (Durable Object): كل IP ليه كائن واحد.
// الطلبات المتزامنة هنا ما تضيعش عدادات (خلاف KV اللي فيه read-modify-write race)،
// فالحد اليومي يتنفذ فعليًا. لو الـ binding مش متضاف (env.QUOTA)، watchdog بيرجع للـ KV القديم.
import { IP_DAILY } from './agents/watchdog.js';

const DAY = 24 * 60 * 60 * 1000;
const CLEANUP_DELAY_MS = 60 * 60 * 1000; // تنظيف السجل بعد انتهاء النافذة بساعة

export class QuotaDO {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const now = Date.now();
    // القراءة مش بتكتب حاجة: النافذة اللي خلصت بتتصفّر في الذاكرة وقت الطلب بس
    let rec = (await this.state.storage.get('day')) || null;
    if (!rec || !(rec.until > now)) rec = { n: 0, until: now + DAY };

    if (request.method === 'POST' && url.pathname === '/hit') {
      rec.n += 1;
      await this.state.storage.put('day', rec);
      await this.state.storage.setAlarm(rec.until + CLEANUP_DELAY_MS);
      return Response.json({ ok: true, n: rec.n, until: rec.until });
    }
    return Response.json({ blocked: rec.n >= IP_DAILY, n: rec.n, until: rec.until });
  }

  // تنظيف ذاتي: لو النافذة انتهت امسح السجل، وإلا وجّه إنذار جديد
  async alarm() {
    const rec = await this.state.storage.get('day');
    if (!rec || !(rec.until > Date.now())) {
      await this.state.storage.deleteAll();
      return;
    }
    await this.state.storage.setAlarm(rec.until + CLEANUP_DELAY_MS);
  }
}
