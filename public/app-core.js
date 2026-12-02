/* الجزء الأول: الإعدادات، الشات، شريط الأدوات. (app-voice.js للصوت، app-modals.js للنوافذ) */
const LANG = 'ar-eg'; // بند 14: لغة الموقع الحالية. التنبيه: بتتبعت للسيرفر وللصوت.
const MAX_FOLLOWUPS = 5;
const REC_MAX_MS = 60000;

// بند 14/21: النصوص الجديدة في مكان واحد (باقي نصوص الواجهة هتتنقل هنا مع إضافة اللغات)
const T = {
  copyDone: 'تم ✓',
  speak: 'اسمع',
  speakStop: 'إيقاف',
  voiceMsg: '(رسالة صوتية) ',
  needOther: 'اكتب نوع الهاتف أو الموديل، أو اكتبه في خانة شرح المشكلة.',
  solved: 'اتحلت',
  solvedDone: 'الحمد لله ✓'
};


const ICON = {
  cam: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l1.6-2.4h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/></svg>',
  mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2"/></svg>',
  spk: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3.5L12 18V6L7.5 10H4zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg>'
};


const brandEl = document.getElementById('brand');
const modelEl = document.getElementById('model');
const otherWrap = document.getElementById('otherWrap');
const otherName = document.getElementById('otherName');
const faultCatEl = document.getElementById('faultCat');
const faultWrap = document.getElementById('faultWrap');
const faultEl = document.getElementById('fault');
const logEl = document.getElementById('log');
const textEl = document.getElementById('text');
const sendBtn = document.getElementById('send');
const startBtn = document.getElementById('start');
const camBtn = document.getElementById('camBtn');
const micBtn = document.getElementById('micBtn');
const fileEl = document.getElementById('file');
const previewBox = document.getElementById('preview');
const previewImg = document.getElementById('previewImg');
const removeImg = document.getElementById('removeImg');
const counterEl = document.getElementById('counter');
const composerEl = document.getElementById('composer');
const endedEl = document.getElementById('ended');
const copyAllBtn = document.getElementById('copyAll') || document.getElementById('copyLast');
const unsolvedBtn = document.getElementById('unsolvedBtn');
const solvedBtn = document.getElementById('solvedBtn');
const phoneArt = document.getElementById('phoneArt');
const modelName = document.getElementById('modelName');
const brandName = document.getElementById('brandName');
const setupMsg = document.getElementById('setupMsg');

camBtn.innerHTML = ICON.cam;
micBtn.innerHTML = ICON.mic;

/* ===== خلفية أدوات وقطع الهواتف (بند 12): بلاطة SVG واحدة مكررة وبتتحرك بالـ transform بس ===== */
(function () {
  const tile =
    "<svg xmlns='http://www.w3.org/2000/svg' width='260' height='260' viewBox='0 0 260 260' fill='none' stroke-linecap='round' stroke-linejoin='round'>" +
    "<g stroke='#22d3ee' stroke-width='3.6' transform='translate(14 14) scale(.55)'><path d='M70 14a22 22 0 0 0-26 28L14 72l14 14 30-30a22 22 0 0 0 28-26l-14 14-12-4-4-12z'/></g>" +
    "<g stroke='#fbbf24' stroke-width='2' transform='translate(170 20) rotate(35)'><rect width='12' height='30' rx='5'/><path d='M6 30v38M2 68h8'/></g>" +
    "<g stroke='#8b5cf6' stroke-width='2' transform='translate(105 125)'><circle r='19'/><circle r='7'/><path d='M0 -20v-7M0 20v7M-20 0h-7M20 0h7M14.1 14.1l5 5M-14.1 14.1l-5 5M14.1 -14.1l5 -5M-14.1 -14.1l-5 -5'/></g>" +
    "<g stroke='#f472b6' stroke-width='2' transform='translate(28 150)'><rect width='42' height='76' rx='9'/><path d='M16 7h10'/><circle cx='21' cy='67' r='2.5'/></g>" +
    "<g stroke='#22d3ee' stroke-width='2' transform='translate(168 160)'><rect x='6' y='6' width='42' height='42' rx='6'/><rect x='17' y='17' width='20' height='20' rx='3'/><path d='M16 0v6M27 0v6M38 0v6M16 48v6M27 48v6M38 48v6M0 16h6M0 27h6M0 38h6M48 16h6M48 27h6M48 38h6'/></g>" +
    "<g stroke='#fbbf24' stroke-width='2' transform='translate(100 20)'><rect width='46' height='24' rx='5'/><path d='M50 8v8M12 7v10M20 7v10'/></g>" +
    "<g stroke='#8b5cf6' stroke-width='2' transform='translate(215 112)'><path d='M0 0h26v14H0zM8 14v10h10V14M13 24v10'/></g>" +
    "<g stroke='#f472b6' stroke-width='2' transform='translate(100 205)'><path d='M0 0h30l10 10v24H0zM8 8h10v8H8z'/></g>" +
    "</svg>";
  document.getElementById('bgArt').style.backgroundImage = 'url("data:image/svg+xml,' + encodeURIComponent(tile) + '")';
})();

const BRAND_COLORS = {
  'Samsung': ['#1428a0', '#4f7cff'], 'Apple iPhone': ['#6b7280', '#e5e7eb'], 'Xiaomi': ['#ff6900', '#ffb27a'],
  'Oppo': ['#0a8f4f', '#5eead4'], 'Realme': ['#f5c518', '#fde68a'], 'Huawei': ['#c8102e', '#fb7185'],
  'Honor': ['#0ea5e9', '#7dd3fc'], 'Vivo': ['#415fff', '#a5b4fc'], 'Infinix': ['#10b981', '#6ee7b7'],
  'Tecno': ['#2563eb', '#93c5fd'], 'Google Pixel': ['#ea4335', '#fbbc04'], 'OnePlus': ['#eb0028', '#fca5a5'],
  'Motorola': ['#5b21b6', '#c4b5fd'], 'Nokia': ['#124191', '#7aa2f7'], 'Sony': ['#111827', '#6b7280'],
  'ZTE / Nubia': ['#0891b2', '#67e8f9'], 'Lenovo': ['#e2231a', '#fca5a5'], 'Itel': ['#f97316', '#fdba74'],
  'Other': ['#475569', '#94a3b8']
};

/* ===== الماركات والموديلات + "هاتف آخر" + "مش لاقي جهازك؟" (آخر حاجة) ===== */
Object.keys(PHONES).forEach((b) => brandEl.add(new Option(b, b)));
brandEl.add(new Option(OTHER_LABEL, OTHER_VALUE));
brandEl.add(new Option(MISSING_LABEL, MISSING_VALUE));

faultCatEl.add(new Option('اختار فئة العيب...', ''));
Object.keys(FAULT_CATEGORIES).forEach((c) => faultCatEl.add(new Option(c, c)));
faultCatEl.addEventListener('change', () => {
  faultEl.innerHTML = '';
  faultEl.add(new Option('اختار العيب...', ''));
  (FAULT_CATEGORIES[faultCatEl.value] || []).forEach((f) => faultEl.add(new Option(f, f)));
  faultWrap.style.display = faultCatEl.value ? 'block' : 'none';
  setupMsg.textContent = '';
});
faultEl.addEventListener('change', () => { setupMsg.textContent = ''; });

const isSafeHex = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v);

function phoneSVG(c1, c2, side) {
  const a = isSafeHex(c1) ? c1 : '#475569';
  const b = isSafeHex(c2) ? c2 : '#94a3b8';
  const id = side + Math.random().toString(36).slice(2, 7);
  if (side === 'front') {
    return '<svg viewBox="0 0 70 130" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient></defs><rect x="3" y="3" width="64" height="124" rx="12" fill="#0b1020" stroke="#aab4d6" stroke-width="2"/><rect x="8" y="10" width="54" height="110" rx="7" fill="url(#' + id + ')"/><circle cx="35" cy="16" r="2.5" fill="#0b1020"/></svg>';
  }
  return '<svg viewBox="0 0 70 130" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="' + id + '" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient></defs><rect x="3" y="3" width="64" height="124" rx="12" fill="url(#' + id + ')" stroke="#aab4d6" stroke-width="2"/><rect x="10" y="10" width="28" height="34" rx="9" fill="#0b1020" opacity=".85"/><circle cx="20" cy="20" r="5" fill="#334155" stroke="#cbd5e1"/><circle cx="20" cy="34" r="5" fill="#334155" stroke="#cbd5e1"/><circle cx="31" cy="27" r="3" fill="#fde68a"/></svg>';
}

const isOtherSelected = () => brandEl.value === OTHER_VALUE || modelEl.value === OTHER_LABEL;
const isMissingSelected = () => brandEl.value === MISSING_VALUE || modelEl.value === MISSING_LABEL;

function updateCard() {
  const cols = BRAND_COLORS[brandEl.value] || BRAND_COLORS['Other'];
  phoneArt.innerHTML = phoneSVG(cols[0], cols[1], 'front') + phoneSVG(cols[0], cols[1], 'back');
  if (isMissingSelected()) { modelName.textContent = ''; brandName.textContent = ''; return; }
  modelName.textContent = isOtherSelected() ? otherName.value.trim() : modelEl.value;
  brandName.textContent = brandEl.value === OTHER_VALUE ? '' : brandEl.value;
}

function syncOther() {
  otherWrap.style.display = isOtherSelected() && !isMissingSelected() ? 'block' : 'none';
}

function loadModels() {
  modelEl.innerHTML = '';
  const b = brandEl.value;
  if (b !== MISSING_VALUE && b !== OTHER_VALUE) (PHONES[b] || []).forEach((m) => modelEl.add(new Option(m, m)));
  if (b !== MISSING_VALUE) modelEl.add(new Option(OTHER_LABEL, OTHER_LABEL));
  modelEl.add(new Option(MISSING_LABEL, MISSING_LABEL));
  if (b === MISSING_VALUE) modelEl.value = MISSING_LABEL;
  else if (b === OTHER_VALUE) modelEl.value = OTHER_LABEL;
  syncOther();
  updateCard();
}

// بند 22: دالة مباشرة بتفتح نموذج "مش لاقي جهازك" (من غير زرار مخفي)
function openMissing() { mm.open(); }

brandEl.addEventListener('change', () => { loadModels(); if (isMissingSelected()) openMissing(); });
modelEl.addEventListener('change', () => { syncOther(); updateCard(); if (isMissingSelected()) openMissing(); });
otherName.addEventListener('input', updateCard);
loadModels();

/* ===== حالة المحادثة ===== */
let info = {};
let messages = [];
let pendingImage = null;
let followups = 0;
let thinkingEl = null;
let thinkTimer = null;
let learn = null; // حالة التعلّم من السيرفر (من غير بيانات شخصية)
let errEl = null;
let sid = 0; // أي رد متأخر من جلسة قديمة بيتتجاهل
let solvedSent = false;

function setBusy(busy) {
  sendBtn.disabled = busy; textEl.disabled = busy; camBtn.disabled = busy; micBtn.disabled = busy; removeImg.disabled = busy;
}

function addHd(d, head, rest) {
  const h = document.createElement('span');
  h.className = 'hd';
  h.textContent = head + ' ';
  d.appendChild(h);
  d.appendChild(document.createTextNode(rest));
}

// بند 26: الرد مقسوم لأسطر بمسافات صغيرة بدل pre-wrap وأسطر فاضية مضاعفة
function renderBotLines(box, text) {
  String(text).split(/\n+/).forEach((raw) => {
    const line = raw.trim();
    if (!line) return;
    const d = document.createElement('div');
    d.className = 'ln';
    let m;
    if (/^المشكلة\s+\S+/.test(line) && (m = line.match(/^([^:：]{3,40}[:：])\s*(.*)$/))) { d.classList.add('prob'); addHd(d, m[1], m[2]); }
    else if ((m = line.match(/^(الحل\s*[:：])\s*(.*)$/))) { d.classList.add('fix'); addHd(d, m[1], m[2]); }
    else if (/^(تنبيه الضمان|ملحوظة مهمة)/.test(line)) { d.classList.add('note'); d.textContent = line; }
    else d.textContent = line;
    if (!box.querySelector('.ln')) d.classList.add('first');
    box.appendChild(d);
  });
}

function addBot(text) {
  const d = document.createElement('div');
  d.className = 'msg bot';
  const top = document.createElement('div');
  top.className = 'msg-top';
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'speak';
  b.innerHTML = ICON.spk + '<span>' + T.speak + '</span>';
  b.addEventListener('click', () => toggleSpeak(b, text));
  top.appendChild(b);
  d.appendChild(top);
  renderBotLines(d, text);
  logEl.appendChild(d);
  logEl.scrollTop = logEl.scrollHeight;
  return d;
}

function addMsg(text, who, imgSrc, isError) {
  if (who === 'bot' && !isError && !imgSrc) return addBot(text);
  const d = document.createElement('div');
  d.className = 'msg ' + who + (isError ? ' err-msg' : '');
  if (imgSrc) { const im = document.createElement('img'); im.src = imgSrc; d.appendChild(im); }
  if (text) d.appendChild(document.createTextNode(text));
  logEl.appendChild(d);
  logEl.scrollTop = logEl.scrollHeight;
  return d;
}

function showThinking() {
  const isFirst = messages.filter((m) => m.role === 'user').length <= 1;
  const expected = isFirst ? 40 : 10;
  thinkingEl = document.createElement('div');
  thinkingEl.className = 'msg bot thinking';
  thinkingEl.innerHTML = '<div class="dots"><i></i><i></i><i></i></div><span></span>';
  logEl.appendChild(thinkingEl);
  logEl.scrollTop = logEl.scrollHeight;
  const txt = thinkingEl.querySelector('span');
  const t0 = Date.now();
  function tick() {
    const s = Math.floor((Date.now() - t0) / 1000);
    const left = expected - s;
    txt.textContent = left > 0
      ? (isFirst ? 'الفني بيحلل حالتك بالتفصيل... الرد متوقع خلال حوالي ' : 'الفني بيراجع ردك... الرد متوقع خلال حوالي ') + left + ' ثانية'
      : 'لسه بيجهز الرد... عدّى ' + s + ' ثانية، استنى شوية';
  }
  tick();
  thinkTimer = setInterval(tick, 1000);
}

function hideThinking() {
  if (thinkTimer) { clearInterval(thinkTimer); thinkTimer = null; }
  if (thinkingEl) { thinkingEl.remove(); thinkingEl = null; }
}

function updateCounter() {
  if (followups === 0) { counterEl.style.display = 'none'; return; }
  counterEl.style.display = 'block';
  counterEl.textContent = 'باقي لك ' + Math.max(0, MAX_FOLLOWUPS - followups) + ' رسائل';
}

function showResultButtons() {
  if (!solvedSent) solvedBtn.disabled = false;
  unsolvedBtn.disabled = false;
}

function endChat() {
  composerEl.style.display = 'none';
  counterEl.style.display = 'none';
  endedEl.style.display = 'block';
  showResultButtons();
}

/* ===== الصفحة الرئيسية أو اختيار جهاز تاني (بند 1) ===== */
function resetToSetup() {
  sid++;
  if (typeof cancelRec === 'function') cancelRec();
  if (typeof stopSpeak === 'function') stopSpeak();
  hideThinking();
  info = {}; messages = []; pendingImage = null; followups = 0;
  learn = null; errEl = null; solvedSent = false;
  logEl.innerHTML = ''; textEl.value = '';
  previewBox.style.display = 'none'; counterEl.style.display = 'none';
  composerEl.style.display = ''; endedEl.style.display = 'none';
  solvedBtn.disabled = true; unsolvedBtn.disabled = true;
   { const sp = solvedBtn.querySelector('span'); if (sp) sp.textContent = T.solved; }
  setBusy(false);
  document.querySelectorAll('.modal-back.open').forEach((m) => m.classList.remove('open'));
  document.getElementById('chat').style.display = 'none';
  document.getElementById('setup').style.display = '';
  document.body.classList.remove('chatting');
  brandEl.selectedIndex = 0; loadModels();
  otherName.value = ''; updateCard();
  document.getElementById('os').value = '';
  faultCatEl.value = ''; faultEl.innerHTML = ''; faultWrap.style.display = 'none';
  document.getElementById('desc').value = '';
  setupMsg.textContent = '';
  window.scrollTo(0, 0);
}
['homeBtn', 'backBtn', 'restart'].forEach((id) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', resetToSetup);
});

/* ===== الصور ===== */
function shrinkImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const max = 1024;
        let w = img.width, h = img.height;
        if (w > max || h > max) { const r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); }
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        const url = c.toDataURL('image/jpeg', 0.8);
        resolve({ url, data: url.split(',')[1], mimeType: 'image/jpeg' });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

camBtn.addEventListener('click', () => fileEl.click());
fileEl.addEventListener('change', async () => {
  const f = fileEl.files[0];
  if (!f) return;
  try {
    pendingImage = await shrinkImage(f);
    previewImg.src = pendingImage.url;
    previewBox.style.display = 'flex';
  } catch (e) {
    addMsg('معرفتش أقرأ الصورة، جرب صورة تانية.', 'bot', null, true);
  }
  fileEl.value = '';
});
removeImg.addEventListener('click', () => { pendingImage = null; previewBox.style.display = 'none'; });

/* ===== الاتصال بالسيرفر ===== */
async function askDiagnose(payload) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 95000);
  try {
    const res = await fetch('/api/diagnose', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: ctrl.signal
    });
    let j = null;
    try { j = await res.json(); } catch (_) { j = null; }
    if (!j) return { error: 'السيرفر رد بشكل غير متوقع.', code: 'bad-response-' + res.status, retry: true };
    if (j.error) return { error: j.error, code: j.code || ('http-' + res.status), retry: j.retry !== false };
    return { answer: j.answer, ended: j.ended, learn: j.learn };
  } catch (e) {
    if (e && e.name === 'AbortError') return { error: 'الرد اتأخر أكتر من المعتاد.', code: 'client-timeout', retry: true };
    return { error: 'مفيش اتصال بالنت أو السيرفر مش متاح دلوقتي.', code: 'client-network', retry: true };
  } finally {
    clearTimeout(timer);
  }
}

function showError(data) {
  if (errEl) { errEl.remove(); errEl = null; }
  const d = addMsg((data.error || 'حصلت مشكلة غير متوقعة.') + (data.retry === false ? '' : '\nرسالتك متسجّلة، دوس "جرّب تاني".'), 'bot', null, true);
  if (data.code) {
    const c = document.createElement('span');
    c.className = 'code';
    c.textContent = 'كود: ' + data.code;
    d.appendChild(c);
  }
  if (data.retry !== false) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'retry'; b.textContent = 'جرّب تاني';
    b.addEventListener('click', () => { d.remove(); errEl = null; ask(); });
    d.appendChild(b);
  }
  errEl = d;
  logEl.scrollTop = logEl.scrollHeight;
}

async function ask() {
  const mySid = sid;
  setBusy(true);
  showThinking();
  const data = await askDiagnose({ ...info, lang: LANG, messages, learn });
  if (mySid !== sid) return;
  hideThinking();

  if (data.error) { showError(data); setBusy(false); return; }
  if (data.learn) learn = data.learn;

  if (data.ended) {
    if (data.answer) { messages.push({ role: 'model', text: data.answer }); addMsg(data.answer, 'bot'); }
    endChat();
    setBusy(false);
    return;
  }

  const answer = data.answer || 'معنديش إجابة دلوقتي، جرب تاني.';
  messages.push({ role: 'model', text: answer });
  addMsg(answer, 'bot');
  showResultButtons();
  if (followups >= MAX_FOLLOWUPS) endChat();
  setBusy(false);
}

startBtn.addEventListener('click', () => {
  if (isMissingSelected()) { openMissing(); return; }
  if (!faultCatEl.value || !faultEl.value) { setupMsg.textContent = 'اختار فئة العيب وبعدها العيب بالتحديد الأول.'; return; }
  const desc = document.getElementById('desc').value.trim();
  if (/هكتب/.test(faultEl.value) && !desc) { setupMsg.textContent = 'اكتب المشكلة في خانة الشرح الأول.'; return; }
  const other = isOtherSelected();
  const typed = otherName.value.trim();
  if (other && !typed && !desc) { setupMsg.textContent = T.needOther; return; }

  info = {
    brand: brandEl.value === OTHER_VALUE ? OTHER_LABEL : brandEl.value,
    model: other ? (typed || 'غير محدد') : modelEl.value,
    customPhone: other,
    os: document.getElementById('os').value.trim(),
    fault: faultCatEl.value + ' - ' + faultEl.value,
    desc
  };
  document.getElementById('setup').style.display = 'none';
  document.getElementById('chat').style.display = 'flex';
  document.body.classList.add('chatting');
  const phone = info.brand === OTHER_LABEL ? info.model : info.brand + ' ' + info.model;
  const first = 'السلام عليكم، معايا ' + phone + '، والمشكلة: ' + faultEl.value + (info.desc ? '. ' + info.desc : '');
  messages.push({ role: 'user', text: first });
  addMsg(first, 'me');
  ask();
});

function submitUser(t, image, fromVoice) {
  if ((!t && !image) || sendBtn.disabled || followups >= MAX_FOLLOWUPS) return false;
  const msg = { role: 'user', text: t || 'دي صورة المشكلة، حللي إيه العطل والحل.' };
  if (image) { msg.media = { data: image.data, mimeType: image.mimeType }; addMsg(t, 'me', image.url); }
  else addMsg((fromVoice ? T.voiceMsg : '') + t, 'me');
  messages.push(msg);
  followups++;
  updateCounter();
  ask();
  return true;
}

function send() {
  if (typeof rec !== 'undefined' && rec && rec.state === 'recording' && !recTarget) { stopRec(); return; }
  const t = textEl.value.trim();
  const img = pendingImage;
    if (submitUser(t, img, false)) {
    textEl.value = '';
    pendingImage = null;
    previewBox.style.display = 'none';
  }
}

sendBtn.addEventListener('click', send);
textEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 700) { e.preventDefault(); send(); }
});

function buildConversation(max) {
  return messages
    .map((m) => (m.role === 'user' ? 'العميل: ' : 'الفني: ') + (m.text || '') + (m.media ? ' [صورة]' : ''))
    .join('\n\n')
    .slice(0, max || 6000);
    }
      /* نسخ المحادثة كلها من أولها لآخرها */
if (copyAllBtn) {
  const copyLbl = copyAllBtn.querySelector('span') || copyAllBtn;
  copyLbl.textContent = 'نسخ المحادثة';
  copyAllBtn.addEventListener('click', async () => {
    const head =
      'الجهاز: ' + (info.brand || '') + ' ' + (info.model || '') +
      (info.os ? ' | النظام: ' + info.os : '') +
      (info.fault ? ' | العيب: ' + info.fault : '');
    const body = messages
      .map((m) => (m.role === 'user' ? 'العميل: ' : 'الفني: ') + (m.text || (m.media ? '(صورة)' : '')))
      .join('\n\n');
    const all = head + '\n\n' + body;
    try {
      await navigator.clipboard.writeText(all);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = all;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (__) {}
      ta.remove();
    }
    copyLbl.textContent = T.copyDone;
    setTimeout(() => { copyLbl.textContent = 'نسخ المحادثة'; }, 1500);
  });
}
