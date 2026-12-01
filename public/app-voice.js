/* الجزء الثاني: تسجيل الصوت (صوت لنص) وقراءة الرد بصوت الوكيل (نص لصوت) */

/* ===== الرسائل الصوتية ===== */
let rec = null, recChunks = [], recStream = null, recTimer = null, recStart = 0;
let recTarget = null; // null = الشات (يتبعت للوكيل) | عنصر textarea = يتكتب جواه
let recBtn = micBtn;
let recCancel = false;

const fmtTime = (ms) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

function setMicIdle(btn) {
  btn.classList.remove('rec');
  btn.innerHTML = ICON.mic;
}
function setMicRec(btn, label) {
  btn.classList.add('rec');
  btn.innerHTML = ICON.stop + '<span>' + label + '</span>';
}

function stopRec() { if (rec && rec.state !== 'inactive') rec.stop(); }
function cancelRec() { if (rec && rec.state === 'recording') { recCancel = true; rec.stop(); } }

async function startRec(btn, target) {
  recBtn = btn; recTarget = target || null;
  if (!navigator.mediaDevices || !window.MediaRecorder) {
    addMsg('المتصفح ده مش بيدعم تسجيل الصوت، اكتب رسالتك.', 'bot', null, true);
    return;
  }
  try {
    recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    addMsg('لازم تسمح للموقع باستخدام الميكروفون عشان تسجّل صوتك.', 'bot', null, true);
    return;
  }
  recChunks = [];
  rec = new MediaRecorder(recStream);
  rec.ondataavailable = (e) => { if (e.data && e.data.size) recChunks.push(e.data); };
  rec.onstop = onRecStop;
  rec.start();
  recStart = Date.now();
  setMicRec(btn, '0:00');
  recTimer = setInterval(() => {
    const ms = Date.now() - recStart;
    setMicRec(btn, fmtTime(ms));
    if (ms >= REC_MAX_MS) stopRec();
  }, 300);
}

function writeStr(v, o, s) { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }

// نحوّل التسجيل لملف WAV (16kHz مونو) عشان يتقبّل في كل المتصفحات
async function blobToWavBase64(blob) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  const arr = await blob.arrayBuffer();
  const decoded = await new Promise((res, rej) => {
    const p = ac.decodeAudioData(arr, res, rej);
    if (p && p.catch) p.catch(rej);
  });
  try { ac.close(); } catch (_) {}
  const rate = 16000;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const off = new OAC(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start(0);
  const rendered = await new Promise((res, rej) => {
    const p = off.startRendering();
    if (p && p.then) p.then(res, rej); else off.oncomplete = (e) => res(e.renderedBuffer);
  });
  const pcm = rendered.getChannelData(0);
  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(buf);
  writeStr(v, 0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true);
  writeStr(v, 8, 'WAVE'); writeStr(v, 12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  writeStr(v, 36, 'data'); v.setUint32(40, pcm.length * 2, true);
  let o = 44;
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    o += 2;
  }
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function flashMic(btn) {
  btn.innerHTML = '⚠️';
  setTimeout(() => setMicIdle(btn), 1500);
}

async function onRecStop() {
  clearInterval(recTimer); recTimer = null;
  const btn = recBtn, target = recTarget, chat = !target, mySid = sid;
  setMicIdle(btn);
  if (recStream) { recStream.getTracks().forEach((t) => t.stop()); recStream = null; }
  const dur = Date.now() - recStart;
  const blob = new Blob(recChunks, { type: (rec && rec.mimeType) || 'audio/webm' });
  rec = null;
  if (recCancel) { recCancel = false; return; }
  if (dur < 700 || blob.size < 1000) {
    if (chat) addMsg('التسجيل قصير أوي، جرّب تاني.', 'bot', null, true);
    else flashMic(btn);
    return;
  }
  let wait = null;
  if (chat) { setBusy(true); wait = addMsg('بحوّل صوتك لنص...', 'me'); }
  else { btn.disabled = true; btn.textContent = '…'; }
  const done = () => {
    if (wait) wait.remove();
    if (chat) setBusy(false); else { btn.disabled = false; setMicIdle(btn); }
  };
  try {
    const audio = await blobToWavBase64(blob);
    const res = await fetch('/api/transcribe', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio, mimeType: 'audio/wav' })
    });
    const j = await res.json();
    if (mySid !== sid) return;
    done();
    if (j.error || !j.text) {
      if (chat) addMsg((j && j.error) || 'معرفتش أحوّل الصوت لنص، جرّب تاني.', 'bot', null, true);
      else flashMic(btn);
      return;
    }
    if (chat) submitUser(j.text, null, true);
    else { target.value = (target.value.trim() ? target.value.trim() + ' ' : '') + j.text; target.focus(); }
  } catch (e) {
    if (mySid !== sid) return;
    done();
    if (chat) addMsg('معرفتش أحوّل الصوت لنص، جرّب تاني أو اكتب رسالتك.', 'bot', null, true);
    else flashMic(btn);
  }
}

micBtn.addEventListener('click', () => {
  if (rec && rec.state === 'recording') { if (recBtn === micBtn) stopRec(); return; }
  if (rec) return;
  startRec(micBtn, null);
});

// مايك جوه كل مربع كتابة
function addFieldMic(ta) {
  const w = document.createElement('div');
  w.className = 'field-wrap';
  ta.parentNode.insertBefore(w, ta);
  w.appendChild(ta);
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'field-mic'; b.innerHTML = ICON.mic; b.title = 'اكتب بصوتك'; b.setAttribute('aria-label', 'اكتب بصوتك');
  w.appendChild(b);
  b.addEventListener('click', () => {
    if (rec && rec.state === 'recording') { if (recBtn === b) stopRec(); return; }
    if (rec) return;
    startRec(b, ta);
  });
}
['desc', 'svMsg', 'muMsg', 'mmMsg', 'msMsg'].forEach((id) => addFieldMic(document.getElementById(id)));

/* ===== بند 4: قراءة الرد بصوت الوكيل. رد واحد بس في نفس الوقت، وزرار تشغيل/إيقاف ===== */
const TTS = { tok: 0, btn: null, el: null };
// ملف صوت صامت قصير: بنشغّله من داخل الضغطة عشان المتصفحات (خصوصًا iOS) تسمح بالتشغيل بعد الانتظار
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
const SYNTH_LANG = { 'ar-eg': 'ar-EG', 'ar': 'ar-SA', 'en': 'en-US', 'zh': 'zh-CN', 'ru': 'ru-RU' };

function setSpeakState(btn, state) {
  btn.classList.toggle('on', state !== 'idle');
  btn.classList.toggle('loading', state === 'loading');
  btn.querySelector('span').textContent = state === 'idle' ? T.speak : T.speakStop;
}

function stopSpeak() {
  TTS.tok++;
  if (TTS.el) { try { TTS.el.pause(); } catch (_) {} TTS.el.dispatchEvent(new Event('ended')); }
  if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (_) {} }
  if (TTS.btn) { setSpeakState(TTS.btn, 'idle'); TTS.btn = null; }
}

// بنقسم الرد على حدود الأسطر والجمل (600 حرف للجزء) عشان الصوت يبدأ بسرعة
function chunkText(text, max) {
  const parts = String(text).replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const out = [];
  let cur = '';
  for (const p of parts) {
    const pieces = p.length > max ? (p.match(/[^.؟?!،]+[.؟?!،]*\s*/g) || [p]).map((x) => x.trim()).filter(Boolean) : [p];
    for (const piece of pieces) {
      if (cur && (cur + ' ' + piece).length > max) { out.push(cur); cur = ''; }
      cur = cur ? cur + ' ' + piece : piece;
    }
  }
  if (cur) out.push(cur);
  return out;
}

async function fetchTts(text) {
  const res = await fetch('/api/tts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang: LANG })
  });
  if (!res.ok) throw new Error('tts-' + res.status);
  return URL.createObjectURL(await res.blob());
}

function playUrl(url, tok) {
  return new Promise((resolve, reject) => {
    const a = TTS.el;
    a.onended = () => { a.onended = null; a.onerror = null; resolve(); };
    a.onerror = () => { a.onended = null; a.onerror = null; reject(new Error('play')); };
    a.src = url;
    a.play().catch(reject);
    if (tok !== TTS.tok) resolve();
  });
}

function synthSpeak(text, tok) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) { reject(new Error('no-synth')); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = SYNTH_LANG[LANG] || 'ar-EG';
    u.onend = () => resolve();
    u.onerror = () => reject(new Error('synth'));
    if (tok !== TTS.tok) { resolve(); return; }
    speechSynthesis.speak(u);
  });
}

async function toggleSpeak(btn, text) {
  if (TTS.btn === btn) { stopSpeak(); return; }
  stopSpeak();
  const tok = ++TTS.tok;
  TTS.btn = btn;
  setSpeakState(btn, 'loading');
  if (!TTS.el) TTS.el = new Audio();
  TTS.el.src = SILENT_WAV;
  TTS.el.play().catch(() => {});

  const chunks = chunkText(text, 600);
  const grab = (i) => fetchTts(chunks[i]).then((u) => ({ u }), (e) => ({ e }));
  let next = chunks.length ? grab(0) : null;
  let i = 0;
  try {
    for (; i < chunks.length; i++) {
      const cur = await next;
      if (tok !== TTS.tok) { if (cur.u) URL.revokeObjectURL(cur.u); return; }
      if (i + 1 < chunks.length) next = grab(i + 1);
      if (cur.e) throw cur.e;
      setSpeakState(btn, 'playing');
      try { await playUrl(cur.u, tok); } finally { URL.revokeObjectURL(cur.u); }
      if (tok !== TTS.tok) return;
    }
  } catch (e) {
    // احتياطي: صوت المتصفح لباقي الرد لو خدمة الصوت فشلت
    try {
      for (; i < chunks.length && tok === TTS.tok; i++) { setSpeakState(btn, 'playing'); await synthSpeak(chunks[i], tok); }
    } catch (_) {
      if (tok === TTS.tok) addMsg('معرفتش أشغّل الصوت دلوقتي، جرّب تاني.', 'bot', null, true);
    }
  } finally {
    if (tok === TTS.tok) stopSpeak();
  }
}
