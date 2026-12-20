// محرك التحليل العميق (حتمي 100% — من غير نموذج): قاعدة المعرفة + قرايات التطبيق + قياسات الفني.
// سلّم الدليل هنا في الكود: ممنوع suspected_part/confirmed من غير قياس فني، و«غير متاح» = غياب دليل مش قيمة.
// النموذج (deep-analyst.js) بيصيغ الرسائل بس — الأرقام والاستنتاجات كلها من هنا.
import { charging, MISSING } from './knowledge/charging.js';

export const SCHEMA_VERSION = 1;
const LEVEL_RANK = { zone: 0, suspected_part: 1, confirmed: 2 };
const CONF_RANK = { 'منخفض': 0, 'متوسط': 1, 'عالي': 2 };
const MISSING_VALUES = new Set([MISSING, 'غير متاح', 'غير متاحة', 'not available', 'n/a', 'na', 'none', 'لا يوجد', '']);

export function isMissingValue(v) {
  if (v === null || v === undefined) return true;
  return MISSING_VALUES.has(String(v).trim().toLowerCase()) || MISSING_VALUES.has(String(v).trim());
}

function num(v) {
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.\-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function matchRule(rule, value) {
  const w = rule.when;
  if (w.kind === 'text') return String(value).trim().toLowerCase() === w.equals;
  const n = num(value);
  if (n === null) return false;
  if (w.kind === 'range') return n >= w.min && n <= w.max;
  if (w.kind === 'max') return n <= w.max;
  if (w.kind === 'min') return n >= w.min;
  return false;
}

function zoneName(id, lang) {
  const z = charging.zones.find((x) => x.id === id);
  return z ? z.name[lang] : 'غير مؤكد';
}

// كشف التناقض بين القراءات — كل ملاحظة بتصب في technician_note
export function checkConsistency({ readings = {}, measurements = [] } = {}) {
  const notes = [];
  for (const [k, v] of Object.entries(readings)) {
    if (isMissingValue(v)) notes.push({ code: 'missing_reading', text_ar: `القراءة «${k}» غير متاحة — ده غياب دليل مش قيمة، فمتتعداش عليها.`, text_en: `Reading "${k}" is not available — that is missing evidence, not a value; do not count it.` });
  }
  const byId = {};
  for (const m of measurements) if (m && m.id) byId[m.id] = m.value;
  const vbusOk = byId.vbus !== undefined && !isMissingValue(byId.vbus) && (num(byId.vbus) || 0) >= 4.4;
  const ibusZero = byId.ibus !== undefined && !isMissingValue(byId.ibus) && (num(byId.ibus) || 0) <= 5;
  if (vbusOk && ibusZero) notes.push({ code: 'vbat_blocks_or_ic', text_ar: 'مفيش تناقض: الجهد واصل والتيار صفر — معناها دائرة الشحن مش بتبدأ أو البطارية مانعة، والقياس الجاي (vbat) بيفرق بينهم.', text_en: 'No contradiction: voltage present with zero current — the charging circuit is not starting or the battery is blocking; the next measurement (vbat) tells them apart.' });
  return notes;
}

export function analyzeCharging({ symptom, readings = {}, measurements = [] } = {}) {
  const sym = charging.symptoms.find((s) => s.id === symptom);
  const doneIds = new Set();
  const evidence = [];
  const changes = [];
  const ruledOut = new Set();
  let best = { level: 'zone', zone: sym ? sym.startZone : 'غير مؤكد', part: null, confidence: 'منخفض', rule: null };
  let lastNext = undefined;

  for (const m of measurements) {
    if (!m || !m.id || isMissingValue(m.value)) {
      if (m && m.id) evidence.push({ source: 'technician_measurement', id: m.id, value: m.value == null ? MISSING : String(m.value), matched: false, note_ar: 'القيمة غير متاحة — غياب دليل، مش دليل.', note_en: 'Value not available — missing evidence, not evidence.' });
      continue;
    }
    const def = charging.measurements.find((x) => x.id === m.id);
    if (!def) continue; // قياس مش في القاعدة — ممنوع يأثر على أي استنتاج
    doneIds.add(m.id);
    const rule = def.rules.find((r) => matchRule(r, m.value));
    if (!rule) {
      evidence.push({ source: 'technician_measurement', id: m.id, value: String(m.value), matched: false, note_ar: 'القيمة خارج التفسيرات المعروفة — مالهاش تفسير عندنا (غير مؤكد).', note_en: 'Value outside known interpretations — no interpretation on file (unconfirmed).' });
      continue;
    }
    evidence.push({
      source: 'technician_measurement', id: m.id, value: String(m.value),
      expected: def.expected.ar, rule: rule.id, matched: true,
      note_ar: rule.note.ar, note_en: rule.note.en
    });
    changes.push({ ar: rule.note.ar, en: rule.note.en });
    for (const z of rule.rulesOut || []) ruledOut.add(z);
    lastNext = rule.next;
    const better = LEVEL_RANK[rule.level] > LEVEL_RANK[best.level]
      || (LEVEL_RANK[rule.level] === LEVEL_RANK[best.level] && CONF_RANK[rule.confidence] > CONF_RANK[best.confidence]);
    if (better) best = { level: rule.level, zone: rule.zone, part: rule.part || null, confidence: rule.confidence, rule: rule.id };
    else if (LEVEL_RANK[rule.level] === LEVEL_RANK[best.level] && rule.part && !best.part) best = { ...best, part: rule.part, zone: rule.zone };
  }

  // قرايات التطبيق دليل مساند بس (ممنوع تسمّي قطعة منها لوحدها)
  for (const [k, v] of Object.entries(readings)) {
    if (!isMissingValue(v)) evidence.push({ source: 'app_reading', id: k, value: String(v), matched: true, note_ar: 'قراءة من التطبيق (دعم مساند).', note_en: 'App reading (supporting evidence).' });
  }

  // القياس الجاي: من آخر قاعدة مطبقة، وإلا أول قياس لسه ما اتعملش بالترتيب
  let next = lastNext === undefined ? null : lastNext;
  if (next !== null && doneIds.has(next)) next = null;
  if (next === null || next === undefined) {
    const first = charging.measurements.find((x) => !doneIds.has(x.id));
    next = first ? first.id : null;
    if (lastNext === null) next = null; // القاعدة قالت الحكاية خلصت
  }

  const checklist = charging.measurements
    .filter((x) => !doneIds.has(x.id))
    .map((x) => ({ id: x.id, tool: x.tool, point: x.point, expected: x.expected }));

  const consistency = checkConsistency({ readings, measurements });
  const analysis = {
    schema_version: SCHEMA_VERSION,
    family: charging.id,
    level: best.level,
    zone: zoneName(best.zone, 'ar'),
    zone_en: zoneName(best.zone, 'en'),
    zone_id: best.zone,
    part_if_any: best.part,
    confidence: best.confidence,
    evidence,
    ruled_out: Array.from(ruledOut).map((z) => zoneName(z, 'ar')),
    next_measurement: next,
    checklist,
    consistency,
    changes
  };
  const msgs = fallbackMessages(analysis);
  analysis.customer_message_ar = msgs.ar;
  analysis.customer_message_en = msgs.en;
  analysis.technician_note = buildTechnicianNote(analysis);
  return analysis;
}

// رسائل افتراضية حتمية (النموذج ممكن يصيغها بس من غير ما يغير الحقائق).
// أسماء القطع بتتكتب بس في المستوى الأعلى من zone — وده المدقق بيراجعه.
const PART_EN = { 'فلاتة الشحن': 'charging flex', 'البطارية': 'battery', 'سوكت الشحن': 'charging port' };

export function fallbackMessages(a) {
  const nextDef = charging.measurements.find((x) => x.id === a.next_measurement);
  const nextAr = nextDef ? nextDef.title.ar : 'مقارنة الحمل عند الفني';
  const nextEn = nextDef ? nextDef.title.en : 'a load test by a technician';
  const partEn = PART_EN[a.part_if_any] || 'suspected part';
  if (a.level === 'confirmed') {
    return {
      ar: `القياسات أكّدت إن ${a.part_if_any} هي سبب العطل. الإصلاح عند فني صيانة: تغيير ${a.part_if_any} والجهاز هيرجع زي الأول.`,
      en: `Measurements confirmed the ${partEn} is the cause. A technician should replace it and the phone will be back to normal.`
    };
  }
  if (a.level === 'suspected_part') {
    return {
      ar: `القياسات بتشير إن ${a.part_if_any} هي الأرجح. التأكيد النهائي محتاج ${nextAr}. روح لفني صيانة ومعاه النتيجة دي.`,
      en: `Measurements point to the ${partEn} as most likely. Final confirmation needs ${nextEn}. Take this result to a repair technician.`
    };
  }
  return {
    ar: `حسب القرايات لحد دلوقتي، المشكلة على الأرجح في ${a.zone}. عشان نحدد سبب العطل بالضبط محتاجين قياس واحد حاسم: ${nextAr}. أي فني عنده ملتيميتر يقدر يعمله.`,
    en: `So far the readings point to the ${a.zone_en}. To pin down the exact cause we need one decisive measurement: ${nextEn}. Any technician with a meter can do it.`
  };
}

function buildTechnicianNote(a) {
  const parts = [`المستوى: ${a.level} — المنطقة: ${a.zone}${a.part_if_any ? ' — القطعة: ' + a.part_if_any : ''} — الثقة: ${a.confidence}.`];
  for (const e of a.evidence) parts.push(`- [${e.source === 'app_reading' ? 'قراءة تطبيق' : 'قياس فني'}] ${e.id} = ${e.value}${e.expected ? ' (المتوقع: ' + e.expected + ')' : ''}: ${e.note_ar}`);
  if (a.ruled_out.length) parts.push('مستبعد: ' + a.ruled_out.join('، ') + '.');
  if (a.consistency.length) for (const c of a.consistency) parts.push('تنبيه: ' + c.text_ar);
  parts.push('القياس الجاي: ' + (a.next_measurement || 'مفيش — الحكاية خلصت') + '.');
  parts.push('السلامة: ' + charging.safety.ar);
  return parts.join('\n');
}

// سلّم الدليل في الكود: مستوى أعلى من غير قياس = رفض
export function validateAnalysis(a, measurements = []) {
  const errors = [];
  for (const k of ['schema_version', 'family', 'level', 'zone', 'part_if_any', 'confidence', 'evidence', 'ruled_out', 'next_measurement', 'customer_message_ar', 'customer_message_en', 'technician_note']) {
    // part_if_any و next_measurement مسموح يكونوا null (من غير قطعة / التحليل خلص) — بس لازم يكونوا موجودين
    if (a[k] === undefined) errors.push('missing:' + k);
    else if (k !== 'part_if_any' && k !== 'next_measurement' && a[k] === null) errors.push('missing:' + k);
  }
  if (!(a.level in LEVEL_RANK)) errors.push('bad:level');
  const techMeasured = (measurements || []).some((m) => m && m.id && !isMissingValue(m.value));
  if (a.level !== 'zone' && !techMeasured) errors.push('ladder:level_requires_measurement');
  if (a.level !== 'zone' && !a.part_if_any) errors.push('ladder:part_required_above_zone');
  if (a.level === 'zone' && a.part_if_any) errors.push('ladder:part_named_at_zone');
  const msgErr = validateCustomerMessage(a.customer_message_ar, a.level, 'ar');
  if (!msgErr.ok) errors.push('message:' + msgErr.error);
  return { ok: errors.length === 0, errors };
}

// ممنوع رسالة العميل تسمّي قطعة في مستوى zone — التسمية بس بقياس.
// الحيلة: أسماء المناطق مسموحة (ده مستوى zone)، فبنشيلها الأول وبعدين ندور على أسماء القطع.
// «البطارية» اسمها اسم منطقة كمان، فبنفحصها بـ assertion pattern (اتكلم عنها كقطعة تالفة = تسمية).
const BATTERY_ASSERT = /(البطارية[^.،]{0,30}(تالفة|تالف|معطلة|معطل|خربانة|ضعيفة|ميتة|بايظة|تتبدل|تتغير|تغيير|تتغ|لازم))|((تالفة|تالف|معطلة|خربانة|ضعيفة|ميتة|بايظة)[^.،]{0,20}البطارية)/;

export function validateCustomerMessage(message, level, lang = 'ar') {
  const text = String(message || '');
  if (!text.trim()) return { ok: false, error: 'empty_message' };
  if (level === 'zone' && lang === 'ar') {
    if (BATTERY_ASSERT.test(text)) return { ok: false, error: 'part_named_without_measurement:البطارية' };
    let t = text;
    for (const z of charging.zones) t = t.split(z.name.ar).join(' ').split(z.name.en).join(' ');
    for (const p of charging.partNames) if (t.includes(p)) return { ok: false, error: 'part_named_without_measurement:' + p };
  }
  return { ok: true };
}

// برومت النموذج: صياغة بس — ممنوع يغير أي حقيقة أو رقم أو مستوى
export function buildAnalystPrompt(a, device = {}, conversation = '') {
  return `
أنت وكيل تحليل عميق في DooZ FIX PHONE. مهمتك الصياغة بس: توصل الحقائق دي للعميل بأسلوب مصري طبيعي دافي، جمل قصيرة، من غير قوالب جامدة ولا اعتذار زيادة.
الحقائق (تحليل حتمي من محرك القياسات — ممنوع تغيرها أو تضيف عليها أي حقيقة أو رقم):
${JSON.stringify({ level: a.level, zone: a.zone, part_if_any: a.part_if_any, confidence: a.confidence, next_measurement: a.next_measurement, changes: a.changes }, null, 2)}
الجهاز: ${device.brand || ''} ${device.model || ''}. المحادثة السابقة (للسياق بس): ${String(conversation).slice(0, 1500) || 'مفيش'}

قواعد صارمة:
1. ممنوع تسمّي أي قطعة (آيسي، مقاومة، فلاتة، سوكت، بطارية) لو المستوى zone — التسمية بس لما تكون في part_if_any.
2. ممنوع أي رقم جديد — الأرقام بس اللي في الحقائق، وكل رقم تقريبي يفضل معلّم «تقريبي».
3. لو اتسألت إنك ذكاء اصطناعي في المحادثة: اعترف بصدق إنك وكيل ذكاء اصطناعي.
4. الرسالة بالعربي المصري + نسخة إنجليزي بسيطة + ملاحظة فنية (technician_note) للصيانة.
5. اخرج JSON بس من غير أي كلام زايد بالشكل ده:
{"customer_message_ar": "...", "customer_message_en": "...", "technician_note": "..."}
`.trim();
}
