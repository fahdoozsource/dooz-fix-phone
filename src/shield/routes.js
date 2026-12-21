// مسارات الشيلد: فحص (رابط/ملف) + التقارير + قاعدة التهديدات + الحالة.
// المسارات جديدة بالكامل — المسارات القائمة والحدود القائمة ما اتلمستش.
import { jsonResponse, readJsonLimited, bodyError } from '../api.js';
import { rateLimited, tooMany } from '../agents/watchdog.js';
import { scanUrl } from './urlScanner.js';
import { scanFile } from './fileScanner.js';
import { analyzeWithAgent } from '../agents/shield-analyst.js';
import { saveReport, getReport, listReports, getThreats, getStatus, getRules, getAudit } from './store.js';
import { auditRequest, screenRequest } from './guardian.js';

function decodeBase64(b64) {
  const clean = String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function withAgentText(env, verdict) {
  try {
    return { ...verdict, agent_text: await analyzeWithAgent(env, verdict) };
  } catch (_) {
    return verdict;
  }
}

export async function handleShield(request, env, ctx, url) {
  const path = url.pathname;

  if (path === '/api/shield/threats' && request.method === 'GET') {
    return jsonResponse({ items: await getThreats(env) });
  }
  if (path === '/api/shield/status' && request.method === 'GET') {
    return jsonResponse(await getStatus(env));
  }
  if (path === '/api/shield/reports' && request.method === 'GET') {
    return jsonResponse({ items: await listReports(env) });
  }
  if (path === '/api/shield/report' && request.method === 'GET') {
    const rep = await getReport(env, url.searchParams.get('id'));
    return rep ? jsonResponse(rep) : jsonResponse({ error: 'not found', code: 'no_report' }, 404);
  }
  if (path === '/api/shield/audit' && request.method === 'GET') {
    return jsonResponse({ items: await getAudit(env) });
  }
  if (path === '/api/shield/rules' && request.method === 'GET') {
    return jsonResponse({ items: await getRules(env) });
  }

  if (path === '/api/shield/scan-url' && request.method === 'POST') {
    if (rateLimited(request, 'shieldScan')) return tooMany();
    let data = {};
    try { data = await readJsonLimited(request); } catch (e) { return bodyError(e, { error: 'بيانات غير صحيحة', code: 'bad', retry: false }); }
    const subject = String(data.url || '').slice(0, 2000);
    const scr = screenRequest(request, subject);
    if (scr.blocked) {
      ctx.waitUntil(auditRequest(request, env, { blocked: true, findings: scr.findings.map((f) => f.key) }));
      return jsonResponse({ error: 'forbidden', code: 'blocked' }, 403);
    }
    const probe = !!data.probe && !rateLimited(request, 'shieldProbe');
    const rules = await getRules(env).catch(() => []);
    const verdict = await scanUrl(subject, { probe, rules });
    const out = await withAgentText(env, verdict);
    ctx.waitUntil(saveReport(env, { subject: out.subject, kind: 'url', verdict: out.verdict, score: out.score, attack_types: out.attack_types, evidence: out.evidence, recommendations: out.recommendations, meta: out.meta }));
    return jsonResponse(out);
  }

  if (path === '/api/shield/scan-file' && request.method === 'POST') {
    if (rateLimited(request, 'shieldScan')) return tooMany();
    let data = {};
    try { data = await readJsonLimited(request); } catch (e) { return bodyError(e, { error: 'بيانات غير صحيحة', code: 'bad', retry: false }); }
    const name = String(data.name || 'file').slice(0, 200);
    const scr = screenRequest(request, name);
    if (scr.blocked) {
      ctx.waitUntil(auditRequest(request, env, { blocked: true, findings: scr.findings.map((f) => f.key) }));
      return jsonResponse({ error: 'forbidden', code: 'blocked' }, 403);
    }
    let bytes;
    try { bytes = decodeBase64(data.content); } catch (_) { return jsonResponse({ error: 'ملف غير صالح', code: 'bad_file', retry: false }, 400); }
    const rules = await getRules(env).catch(() => []);
    const verdict = await scanFile(bytes, name, { rules });
    const out = await withAgentText(env, verdict);
    ctx.waitUntil(saveReport(env, { subject: out.subject, kind: 'file', verdict: out.verdict, score: out.score, attack_types: out.attack_types, evidence: out.evidence, recommendations: out.recommendations, meta: out.meta }));
    return jsonResponse(out);
  }

  return jsonResponse({ error: 'Method not allowed' }, 405);
}
