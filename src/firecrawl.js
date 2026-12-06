// بحث الويب عبر Firecrawl (بديل بحث جيميناي). لو مش متفعّل أو فشل أو خلص الحد اليومي: بيرجع null
// والمتصل يكمل ببحث جيميناي القديم، فالموقع ما يقفش أبدًا بسبب Firecrawl.
const ENDPOINT = 'https://api.firecrawl.dev/v2/search';
const DEFAULT_DAILY_CAP = 150; // أقصى عدد استعلامات في اليوم (يحمي الحد المجاني)

export function firecrawlOn(env) {
  return !!(env && String(env.FIRECRAWL_API_KEY || '').trim());
}

async function underDailyCap(env, n) {
  if (!env.FEEDBACK) return true; // مفيش KV: نكمل من غير عدّاد
  const cap = parseInt(env.FIRECRAWL_DAILY_CAP, 10) || DEFAULT_DAILY_CAP;
  const key = 'fc:count:' + new Date().toISOString().slice(0, 10);
  try {
    const used = parseInt(await env.FEEDBACK.get(key), 10) || 0;
    if (used + n > cap) return false;
    await env.FEEDBACK.put(key, String(used + n), { expirationTtl: 172800 });
  } catch (_) { /* العدّاد مش أساسي */ }
  return true;
}

async function callApi(env, query, limit, location, timeoutMs) {
  const body = { query, limit, sources: ['web'] };
  if (location) body.location = location;
  return fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + String(env.FIRECRAWL_API_KEY).trim() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
}

// يرجّع [{ title, url, description }] أو [] عند أي فشل
export async function firecrawlSearch(env, query, opts = {}) {
  const limit = opts.limit || 5, timeoutMs = opts.timeoutMs || 9000;
  try {
    let res = await callApi(env, query, limit, opts.location, timeoutMs);
    if (res.status === 400 && opts.location) res = await callApi(env, query, limit, '', timeoutMs); // ممكن location مش مقبول
    if (!res.ok) { console.log('[firecrawl] http', res.status); return []; }
    const json = await res.json();
    const d = json && json.data;
    const rows = Array.isArray(d) ? d : (d && Array.isArray(d.web) ? d.web : []);
    return rows
      .map((r) => ({ title: String(r.title || '').trim(), url: String(r.url || '').trim(), description: String(r.description || r.snippet || '').trim() }))
      .filter((r) => /^https?:\/\//.test(r.url));
  } catch (e) {
    console.log('[firecrawl] error:', e && e.name, e && e.message);
    return [];
  }
}

function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } }

// يشغّل كذا استعلام بالتوازي ويرجّع { text, sites } جاهز يتحط في البرومبت، أو null
export async function searchContext(env, queries, opts = {}) {
  if (!firecrawlOn(env)) return null;
  const qs = (queries || []).map((q) => String(q || '').trim()).filter(Boolean).slice(0, 3);
  if (!qs.length) return null;
  if (!(await underDailyCap(env, qs.length))) { console.log('[firecrawl] daily cap reached'); return null; }
  const lists = await Promise.all(qs.map((q) => firecrawlSearch(env, q, opts)));
  const seen = new Set(), lines = [], sites = [];
  for (const rows of lists) {
    for (const r of rows) {
      if (seen.has(r.url)) continue;
      seen.add(r.url);
      const h = host(r.url);
      if (h && !sites.includes(h)) sites.push(h);
      lines.push('- ' + (r.title || h).slice(0, 140) + ' [' + h + ']: ' + r.description.slice(0, 420) + ' (' + r.url + ')');
      if (lines.length >= 12) break;
    }
  }
  if (!lines.length) return null;
  return { text: lines.join('\n').slice(0, 5000), sites: sites.slice(0, 3) };
}
