// Dooz Shield — واجهة الصفحة (AR/EN كاملة، من غير أي نص مكشوف)
(() => {
  'use strict';

  const S = {
    ar: {
      home: 'الموقع الرئيسي',
      dlApp: '⬇ حمّل التطبيق',
      heroTitle: 'درع الحماية — فحص وحماية',
      heroSub: 'افحص أي رابط أو ملف أو APK قبل ما تفتحه أو تثبّته — كشف التهديد بالتحديد مع الدليل، وحماية مستمرة للموقع والعقل من الهجمات والثغرات.',
      badgeResearch: 'باحث محدَّث يوميًا',
      badgeGuardian: 'حارس الموقع شغال',
      badgeRules: (n) => 'قواعد كشف نشطة: ' + n,
      scanTitle: 'فحص جديد',
      tabUrl: 'رابط / موقع',
      tabFile: 'ملف / APK',
      urlLabel: 'الرابط اللي عايز تفحصه',
      probeLabel: 'فحص مباشر للصفحة (آمن)',
      scanUrlBtn: 'افحص الرابط',
      fileLabel: 'الملف (APK/ZIP بأي حجم — غيرهما أقصى 5MB)',
      fileHint: 'ملفات APK بتتقري محليًا على جهازك (الهيكل + الصلاحيات + عيّنات الكود) — الجزء الصغير ده بس اللي بيتبعت للتحليل، والملف نفسه ما بيشتغلش وما بيتخزنش أبدًا.',
      scanFileBtn: 'افحص الملف',
      busy: 'جاري الفحص...',
      errorNet: 'حصلت مشكلة في الاتصال. حاول تاني.',
      resultTitle: 'نتيجة الفحص',
      evidenceTitle: 'الدليل',
      recTitle: 'التوصيات',
      threatsTitle: 'أحدث التهديدات',
      threatsSub: 'من الباحث: بيبحث يوميًا في مصادر الثغرات والبرمجيات الخبيثة ويحدّث قاعدة الكشف.',
      noThreats: 'لسه مفيش تهديدات مسجلة — الباحث هيشتغل في أول دورة.',
      statusTitle: 'حالة الحماية',
      stResearch: 'آخر بحث',
      stRules: 'قواعد الكشف',
      stThreats: 'التهديدات في القاعدة',
      stReports: 'فحوصات محفوظة',
      stAudit: 'محاولات رصد',
      stGuardian: 'حارس الموقع',
      stOn: 'شغال ✅',
      never: 'لسه ما اشتغلش',
      footer: 'Dooz Shield — حماية حقيقية بدليل، من غير وعود وهمية.',
      backHome: 'العودة للموقع الرئيسي',
      verdict: { clean: 'نظيف ✅', suspicious: 'مشبوه ⚠️', dangerous: 'خطير 🚫' },
      sev: { low: 'منخفضة', medium: 'متوسطة', high: 'عالية', critical: 'حرجة' },
      kind: { url: 'رابط', file: 'ملف' }
    },
    en: {
      home: 'Main site',
      dlApp: '⬇ Get the app',
      heroTitle: 'The Shield — scan & protect',
      heroSub: 'Scan any link, file, or APK before you open or install it — the exact threat with evidence, plus continuous protection of the site and brain against attacks and vulnerabilities.',
      badgeResearch: 'Researcher updated daily',
      badgeGuardian: 'Site guardian active',
      badgeRules: (n) => 'Active detection rules: ' + n,
      scanTitle: 'New scan',
      tabUrl: 'Link / website',
      tabFile: 'File / APK',
      urlLabel: 'The link you want to scan',
      probeLabel: 'Live page probe (safe)',
      scanUrlBtn: 'Scan link',
      fileLabel: 'File (APK/ZIP any size — others max 5MB)',
      fileHint: 'APK files are read locally on your device (structure + permissions + code samples) — only that small extract is sent for analysis; the file itself is never executed or stored.',
      scanFileBtn: 'Scan file',
      busy: 'Scanning...',
      errorNet: 'Could not connect. Please try again.',
      resultTitle: 'Scan result',
      evidenceTitle: 'Evidence',
      recTitle: 'Recommendations',
      threatsTitle: 'Latest threats',
      threatsSub: 'From the researcher: daily search across vulnerability and malware sources that update the detection database.',
      noThreats: 'No threats recorded yet — the researcher runs on its first cycle.',
      statusTitle: 'Protection status',
      stResearch: 'Last research',
      stRules: 'Detection rules',
      stThreats: 'Threats in database',
      stReports: 'Saved scans',
      stAudit: 'Logged attempts',
      stGuardian: 'Site guardian',
      stOn: 'Active ✅',
      never: 'Not yet',
      footer: 'Dooz Shield — real protection with evidence, no fake promises.',
      backHome: 'Back to the main site',
      verdict: { clean: 'Clean ✅', suspicious: 'Suspicious ⚠️', dangerous: 'Dangerous 🚫' },
      sev: { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' },
      kind: { url: 'Link', file: 'File' }
    }
  };

  let lang = 'ar';
  const $ = (id) => document.getElementById(id);
  const t = () => S[lang];

  function applyLang() {
    const L = t();
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    $('lang-toggle').textContent = lang === 'ar' ? 'EN' : 'AR';
    $('link-home').textContent = L.home;
    $('hero-title').textContent = L.heroTitle;
    $('hero-sub').textContent = L.heroSub;
    $('scan-title').textContent = L.scanTitle;
    $('tab-url').textContent = L.tabUrl;
    $('tab-file').textContent = L.tabFile;
    $('url-label').textContent = L.urlLabel;
    $('probe-label').textContent = L.probeLabel;
    $('scan-url-btn').textContent = L.scanUrlBtn;
    $('file-label').textContent = L.fileLabel;
    $('file-hint').textContent = L.fileHint;
    $('scan-file-btn').textContent = L.scanFileBtn;
    $('result-title').textContent = L.resultTitle;
    $('evidence-title').textContent = L.evidenceTitle;
    $('rec-title').textContent = L.recTitle;
    $('threats-title').textContent = L.threatsTitle;
    $('threats-sub').textContent = L.threatsSub;
    $('status-title').textContent = L.statusTitle;
    $('footer-note').textContent = L.footer;
    $('link-home2').textContent = L.backHome;
    $('dl-app').textContent = L.dlApp;
    try { localStorage.setItem('dooz_shield_lang', lang); } catch (_) {}
    // الويدجت المشترك بياخد اللغة الجديدة من غير ما الصفحة تعيد تحميلها
    document.dispatchEvent(new CustomEvent('dooz:language', { detail: lang }));
  }

  async function api(path, opts) {
    const res = await fetch(path, opts);
    if (!res.ok) throw new Error('http ' + res.status);
    return res.json();
  }

  function showBusy(on) {
    $('busy').classList.toggle('hidden', !on);
    $('busy').textContent = t().busy;
    $('error').classList.add('hidden');
    $('scan-url-btn').disabled = on;
    $('scan-file-btn').disabled = on;
  }

  function showError(msg) {
    $('error').textContent = msg;
    $('error').classList.remove('hidden');
  }

  function renderResult(v) {
    const L = t();
    $('result-card').classList.remove('hidden');
    const badge = $('verdict-badge');
    badge.className = 'verdict ' + v.verdict;
    badge.textContent = L.verdict[v.verdict] || v.verdict;
    $('verdict-summary').textContent = (lang === 'ar' ? (v.agent_text && v.agent_text.threat_ar) : (v.agent_text && v.agent_text.threat_en)) || '';
    if (!(v.agent_text && (v.agent_text.threat_ar || v.agent_text.detail_ar))) {
      $('verdict-summary').textContent = (lang === 'ar' ? 'الموضوع: ' : 'Subject: ') + v.subject;
    }

    const chips = $('attack-types');
    chips.innerHTML = '';
    for (const at of v.attack_types || []) {
      const s = document.createElement('span');
      s.className = 'chip';
      s.textContent = lang === 'ar' ? at.ar : at.en;
      chips.appendChild(s);
    }

    const ev = $('evidence-list');
    ev.innerHTML = '';
    for (const e of v.evidence || []) {
      const li = document.createElement('li');
      const txt = (lang === 'ar' ? e.ar : e.en) + (e.detail ? ' — ' + e.detail : '');
      li.innerHTML = '<div></div><div class="w"></div>';
      li.children[0].textContent = txt;
      li.children[1].textContent = '+' + (e.weight || 0);
      ev.appendChild(li);
    }
    if (!ev.children.length) {
      const li = document.createElement('li');
      li.textContent = lang === 'ar' ? 'مفيش مؤشرات — النتيجة نظيفة.' : 'No indicators — the result is clean.';
      ev.appendChild(li);
    }

    const rec = $('rec-list');
    rec.innerHTML = '';
    for (const r of v.recommendations || []) {
      const li = document.createElement('li');
      li.textContent = lang === 'ar' ? r.ar : r.en;
      rec.appendChild(li);
    }

    const meta = [];
    if (v.meta && v.meta.sha256) meta.push('SHA-256: ' + v.meta.sha256);
    if (v.meta && v.meta.size != null) meta.push((lang === 'ar' ? 'الحجم: ' : 'Size: ') + v.meta.size + ' bytes');
    if (v.meta && v.meta.permissions && v.meta.permissions.length) meta.push((lang === 'ar' ? 'الصلاحيات: ' : 'Permissions: ') + v.meta.permissions.slice(0, 12).join(', '));
    if (v.meta && v.meta.chain && v.meta.chain.length) meta.push('Redirects: ' + v.meta.chain.join(' → '));
    if (v.agent_text && (lang === 'ar' ? v.agent_text.detail_ar : v.agent_text.detail_en)) meta.push(lang === 'ar' ? v.agent_text.detail_ar : v.agent_text.detail_en);
    $('meta-box').innerHTML = '';
    for (const m of meta) {
      const d = document.createElement('div');
      d.textContent = m;
      $('meta-box').appendChild(d);
    }
    $('result-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function scanUrl() {
    const url = $('url-input').value.trim();
    if (!url) return;
    showBusy(true);
    try {
      const v = await api('/api/shield/scan-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, probe: $('probe-check').checked })
      });
      showBusy(false);
      renderResult(v);
    } catch (_) {
      showBusy(false);
      showError(t().errorNet);
    }
  }

  function b64Encode(u8) {
    let bin = '';
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  async function scanFile() {
    const f = $('file-input').files[0];
    if (!f) return;
    const L = t();
    showBusy(true);
    try {
      const zipFamily = /\.(apk|zip|apks|xapk|jar|aab)$/i.test(f.name) || f.size > 5 * 1024 * 1024;
      if (zipFamily && typeof DoozApkExtract !== 'undefined') {
        // مسار الأجزاء: الملف بيتقري على الجهاز وبتتبعت عيّنات صغيرة فقط (جسم JSON ≤8MB زي الحد المعتاد)
        const parts = await DoozApkExtract.extractApkParts(f);
        if (parts && (parts.manifest || parts.dex.length || parts.entries.length)) {
          const v = await api('/api/shield/scan-apk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: f.name, size: parts.size, sha256: parts.sha256,
              entries: parts.entries, entryCount: parts.entries.length, hasLib: parts.hasLib,
              manifest: parts.manifest ? b64Encode(parts.manifest) : null,
              dex: parts.dex.map((d) => ({ name: d.name, data: b64Encode(d.data) })),
              certs: parts.certs.map((c) => ({ name: c.name, data: b64Encode(c.data) }))
            })
          });
          showBusy(false);
          renderResult(v);
          return;
        }
      }
      if (f.size > 5 * 1024 * 1024) {
        showBusy(false);
        showError(lang === 'ar' ? 'الملف ده مش APK/ZIP صالح وفوق 5MB — جرب لينك بدل منه.' : 'Not a valid APK/ZIP and larger than 5MB — try scanning its link instead.');
        return;
      }
      // الملفات الصغيرة: فحص كامل زي ما هو
      const buf = await f.arrayBuffer();
      const v = await api('/api/shield/scan-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: f.name, content: b64Encode(new Uint8Array(buf)) })
      });
      showBusy(false);
      renderResult(v);
    } catch (_) {
      showBusy(false);
      showError(L.errorNet);
    }
  }

  function renderThreats(items) {
    const L = t();
    const box = $('threats-list');
    box.innerHTML = '';
    if (!items || !items.length) {
      box.textContent = L.noThreats;
      return;
    }
    for (const th of items.slice(0, 12)) {
      const div = document.createElement('div');
      div.className = 't-item';
      const head = document.createElement('div');
      head.className = 't-head';
      const sev = document.createElement('span');
      sev.className = 'sev ' + th.severity;
      sev.textContent = L.sev[th.severity] || th.severity;
      const title = document.createElement('strong');
      title.textContent = (lang === 'ar' ? (th.title_ar || th.title) : (th.title_en || th.title)) || th.title || '';
      head.appendChild(sev);
      head.appendChild(title);
      div.appendChild(head);
      const what = document.createElement('p');
      what.textContent = (lang === 'ar' ? (th.what_ar || th.what) : (th.what_en || th.what)) || th.what || '';
      div.appendChild(what);
      const def = document.createElement('p');
      def.className = 'src';
      def.textContent = (lang === 'ar' ? (th.defense_ar || th.defense) : (th.defense_en || th.defense)) || '';
      if (def.textContent) div.appendChild(def);
      const src = document.createElement('p');
      src.className = 'src';
      src.textContent = th.source || '';
      div.appendChild(src);
      box.appendChild(div);
    }
  }

  function renderStatus(st) {
    const L = t();
    const box = $('status-box');
    box.innerHTML = '';
    const rows = [
      [L.stGuardian, st.guardian ? L.stOn : '—'],
      [L.stResearch, st.lastResearchAt ? new Date(st.lastResearchAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US') : L.never],
      [L.stRules, String(st.rulesCount || 0)],
      [L.stThreats, String(st.threatsCount || 0)],
      [L.stReports, String(st.reportsCount || 0)],
      [L.stAudit, String(st.auditCount || 0)]
    ];
    for (const [k, v] of rows) {
      const d = document.createElement('div');
      const a = document.createElement('span');
      a.textContent = k;
      const b = document.createElement('span');
      b.textContent = v;
      d.appendChild(a);
      d.appendChild(b);
      box.appendChild(d);
    }
    $('badge-guardian').textContent = st.guardian ? L.badgeGuardian : L.stGuardian;
    $('badge-research').textContent = L.badgeResearch;
    $('badge-rules').textContent = L.badgeRules(st.rulesCount || 0);
  }

  async function loadStatus() {
    try {
      const [st, th] = await Promise.all([api('/api/shield/status'), api('/api/shield/threats')]);
      renderStatus(st);
      renderThreats(th.items || th);
    } catch (_) { /* الصفحة تفضل شغالة حتى لو البيانات ما اتحمّلتش */ }
  }

  // الأحداث
  $('lang-toggle').addEventListener('click', () => { lang = lang === 'ar' ? 'en' : 'ar'; applyLang(); loadStatus(); });
  for (const tab of document.querySelectorAll('.tab')) {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((x) => x.classList.remove('active'));
      tab.classList.add('active');
      $('pane-url').classList.toggle('hidden', tab.dataset.tab !== 'url');
      $('pane-file').classList.toggle('hidden', tab.dataset.tab !== 'file');
    });
  }
  $('scan-url-btn').addEventListener('click', scanUrl);
  $('scan-file-btn').addEventListener('click', scanFile);
  $('url-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') scanUrl(); });

  try {
    const saved = localStorage.getItem('dooz_shield_lang');
    if (saved === 'en' || saved === 'ar') lang = saved;
    else lang = /^ar/i.test(navigator.language) ? 'ar' : 'en';
  } catch (_) {}
  applyLang();
  loadStatus();
})();
