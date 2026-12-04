// سجل الوكلاء (الموارد البشرية): ملف إعدادات فقط، مش ذكاء اصطناعي.
// phase = المرحلة اللي الوكيل بيتضاف فيها. enabled بيتقلب true لما ملفه يتعمل ويتختبر.

const agent = (id, name, role, file, phase, ai, enabled = false) =>
  Object.freeze({ id, name, role, file, phase, ai, enabled });

export const AGENTS = Object.freeze({
  manager: agent('manager', 'عمر', 'مدير العمليات', 'worker.js', 2, 'no', true),
  receptionist: agent('receptionist', 'سلمى', 'الاستقبال', 'src/agents/receptionist.js', 2, 'no', true),
  techExpert: agent('techExpert', 'م. كريم', 'كبير الفنيين', 'src/agents/tech-expert.js', 2, 'yes', true),
  phoneResearcher: agent('phoneResearcher', 'ياسين', 'باحث الهواتف', 'src/agents/phone-researcher.js', 4, 'cron', true),
  pricing: agent('pricing', 'مصطفى', 'الأسعار', 'src/agents/pricing-agent.js', 2, 'on-demand', true),
  editor: agent('editor', 'أ. هدى', 'المدقق', 'src/agents/editor-agent.js', 3, 'no', true),
  assembler: agent('assembler', 'منى', 'رئيسة التحرير', 'src/agents/assembler.js', 3, 'no', true),
  weeklyAnalyst: agent('weeklyAnalyst', 'نور', 'السكرتيرة', 'src/agents/weekly-analyst.js', 4, 'no', true),
  skillDeveloper: agent('skillDeveloper', 'د. طارق', 'مدرّب الفريق', 'src/agents/skill-developer.js', 4, 'cron'),
  watchdog: agent('watchdog', 'عم صبري', 'الأمن', 'src/agents/watchdog.js', 4, 'no', true)
});

export const getAgent = (id) => AGENTS[id] || null;
export const isEnabled = (id) => !!(AGENTS[id] && AGENTS[id].enabled);
