// «اسأل Zimil Ai» — فقاعة دائره عائمة زي الماسنجر.
// الدائرة بتتحرك بالماوس أو اللمس، ومكانها بيتحفظ في المتصفح بين صفحات الموقع.
// مفيش أي مفاتيح هنا: الدردشة بتتكلم مع /api/zimil-chat والسيرفر بيحتفظ بالرابط السري.
(() => {
  'use strict';

  const MAX = 600;
  const POSITION_KEY = 'dfp_zimil_position_v1';
  const MARGIN = 8;
  const DRAG_THRESHOLD = 6;
  const S = {
    ar: {
      fab: 'اسأل Zimil Ai',
      move: 'اسحب الدائرة لتحريكها — اضغط لفتح الدردشة',
      title: 'Zimil Ai — المساعد الذكي',
      welcome: 'أهلاً 👋 اسألني عن أي حاجة — الموقع، تشخيص الموبايلات، أو أي سؤال عام.',
      ph: 'اكتب سؤالك... (600 حرف كحد أقصى)',
      send: 'إرسال',
      close: 'إغلاق',
      thinking: 'بيفكر... ⏳',
      errNet: 'حصلت مشكلة في الاتصال. حاول تاني.',
      errRate: 'الحد المؤقت للزوار — استنى شوية وجرّب تاني 🙏',
      errDown: 'الخدمة نايمة دلوقتي — جرّب بعد شوية 😴',
      errLong: 'الرسالة أطول من 600 حرف — اختصرها شوية 🙏'
    },
    en: {
      fab: 'Ask Zimil Ai',
      move: 'Drag the circle to move it — tap to open chat',
      title: 'Zimil Ai — smart assistant',
      welcome: 'Hi 👋 Ask me anything — the site, phone diagnosis, or any general question.',
      ph: 'Type your question... (max 600 chars)',
      send: 'Send',
      close: 'Close',
      thinking: 'Thinking... ⏳',
      errNet: 'Connection problem. Try again.',
      errRate: 'Guest rate limit — wait a bit and retry 🙏',
      errDown: 'The service is sleeping right now — try again later 😴',
      errLong: 'Message is over 600 chars — shorten it 🙏'
    }
  };
  const L = () => (String(document.documentElement.lang || 'ar').toLowerCase().startsWith('ar') ? S.ar : S.en);
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  let built = false;
  let btn, panel, msgs, input, sendBtn, countEl, titleEl, closeBtn, welcomeEl;
  let drag = null;
  let lastDragEnd = 0;
  let savedPosition = null;

  function bounds() {
    const width = btn.offsetWidth || 56;
    const height = btn.offsetHeight || 56;
    return {
      minX: MARGIN,
      minY: MARGIN,
      maxX: Math.max(MARGIN, window.innerWidth - width - MARGIN),
      maxY: Math.max(MARGIN, window.innerHeight - height - MARGIN)
    };
  }

  function positionPanel() {
    if (!panel || !btn || !panel.classList.contains('open')) return;
    const b = btn.getBoundingClientRect();
    const width = panel.offsetWidth || Math.min(340, window.innerWidth - 32);
    const height = panel.offsetHeight || Math.min(460, window.innerHeight - 110);
    const maxX = Math.max(MARGIN, window.innerWidth - width - MARGIN);
    const maxY = Math.max(MARGIN, window.innerHeight - height - MARGIN);
    let x = clamp(b.left, MARGIN, maxX);
    let y = b.top - height - 12;
    if (y < MARGIN) y = b.bottom + 12;
    y = clamp(y, MARGIN, maxY);
    panel.style.left = Math.round(x) + 'px';
    panel.style.top = Math.round(y) + 'px';
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
  }

  function setPosition(x, y) {
    const b = bounds();
    const nextX = clamp(Number.isFinite(x) ? x : b.minX, b.minX, b.maxX);
    const nextY = clamp(Number.isFinite(y) ? y : b.minY, b.minY, b.maxY);
    btn.style.left = Math.round(nextX) + 'px';
    btn.style.top = Math.round(nextY) + 'px';
    btn.style.right = 'auto';
    btn.style.bottom = 'auto';
    positionPanel();
  }

  function readSavedPosition() {
    try {
      const value = JSON.parse(localStorage.getItem(POSITION_KEY) || 'null');
      if (value && Number.isFinite(value.x) && Number.isFinite(value.y)) {
        return { x: clamp(value.x, 0, 1), y: clamp(value.y, 0, 1) };
      }
    } catch (_) { /* المتصفح ممكن يمنع localStorage — السحب يفضل شغال */ }
    return null;
  }

  function savePosition() {
    const rect = btn.getBoundingClientRect();
    const b = bounds();
    const rangeX = Math.max(1, b.maxX - b.minX);
    const rangeY = Math.max(1, b.maxY - b.minY);
    savedPosition = {
      x: clamp((rect.left - b.minX) / rangeX, 0, 1),
      y: clamp((rect.top - b.minY) / rangeY, 0, 1)
    };
    try { localStorage.setItem(POSITION_KEY, JSON.stringify(savedPosition)); } catch (_) {}
  }

  function restorePosition() {
    if (!savedPosition) return;
    const b = bounds();
    setPosition(b.minX + savedPosition.x * (b.maxX - b.minX), b.minY + savedPosition.y * (b.maxY - b.minY));
  }

  function refreshStrings() {
    if (!btn) return;
    const T = L();
    const isArabic = T === S.ar;
    btn.setAttribute('aria-label', T.fab);
    btn.setAttribute('title', T.move);
    btn.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight');
    panel.setAttribute('aria-label', T.title);
    panel.dir = isArabic ? 'rtl' : 'ltr';
    titleEl.textContent = T.title;
    closeBtn.setAttribute('aria-label', T.close);
    input.placeholder = T.ph;
    input.setAttribute('aria-label', T.ph);
    sendBtn.textContent = T.send;
    welcomeEl.textContent = T.welcome;
  }

  function togglePanel() {
    const open = panel.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
    if (open) {
      positionPanel();
      input.focus();
    }
  }

  function bubble(cls, text) {
    const node = el('div', 'z-b ' + cls, text);
    msgs.appendChild(node);
    msgs.scrollTop = msgs.scrollHeight;
    return node;
  }

  async function send() {
    const text = input.value.trim();
    if (!text || sendBtn.disabled) return;
    const T = L();
    if (text.length > MAX) { bubble('z-err', T.errLong); return; }
    bubble('z-me', text);
    input.value = '';
    countEl.textContent = '0/' + MAX;
    sendBtn.disabled = true;
    const waiting = bubble('z-bot', T.thinking);
    try {
      const res = await fetch('/api/zimil-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });
      const data = await res.json().catch(() => null);
      waiting.remove();
      if (res.ok && data && data.reply) {
        bubble('z-bot', data.reply);
      } else {
        const code = data && data.code;
        const message = code === 'rate' ? T.errRate : code === 'down' ? T.errDown : code === 'too_long' ? T.errLong : (data && data.error) || T.errNet;
        bubble('z-err', message);
      }
    } catch (_) {
      waiting.remove();
      bubble('z-err', T.errNet);
    } finally {
      sendBtn.disabled = false;
      input.focus();
    }
  }

  function onPointerDown(event) {
    if (event.button != null && event.button !== 0) return;
    const rect = btn.getBoundingClientRect();
    drag = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      moved: false
    };
    try { btn.setPointerCapture(event.pointerId); } catch (_) {}
  }

  function onPointerMove(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
    if (!drag.moved && distance < DRAG_THRESHOLD) return;
    drag.moved = true;
    btn.classList.add('dragging');
    setPosition(event.clientX - drag.offsetX, event.clientY - drag.offsetY);
    event.preventDefault();
  }

  function onPointerEnd(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const moved = drag.moved;
    drag = null;
    btn.classList.remove('dragging');
    if (moved) {
      lastDragEnd = Date.now();
      savePosition();
    }
    try {
      if (btn.hasPointerCapture(event.pointerId)) btn.releasePointerCapture(event.pointerId);
    } catch (_) {}
  }

  function onButtonKeydown(event) {
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 24 : 12;
    const rect = btn.getBoundingClientRect();
    setPosition(rect.left + direction[0] * step, rect.top + direction[1] * step);
    savePosition();
  }

  function build() {
    if (built) return;
    built = true;

    btn = el('button');
    btn.id = 'zimilBtn';
    btn.type = 'button';
    const icon = el('span', 'z-icon', '💬');
    icon.setAttribute('aria-hidden', 'true');
    btn.appendChild(icon);

    panel = el('div');
    panel.id = 'zimilPanel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    const head = el('div', 'z-head');
    titleEl = el('b');
    closeBtn = el('button', 'z-close', '✕');
    closeBtn.type = 'button';
    head.appendChild(titleEl);
    head.appendChild(closeBtn);

    msgs = el('div', 'z-msgs');
    welcomeEl = el('div', 'z-b z-bot');
    msgs.appendChild(welcomeEl);

    const form = el('form', 'z-form');
    input = el('input');
    input.type = 'text';
    input.maxLength = MAX;
    sendBtn = el('button', 'z-send');
    sendBtn.type = 'submit';
    countEl = el('div', 'z-count', '0/' + MAX);
    form.appendChild(input);
    form.appendChild(sendBtn);

    panel.appendChild(head);
    panel.appendChild(msgs);
    panel.appendChild(form);
    panel.appendChild(countEl);
    document.body.appendChild(panel);
    document.body.appendChild(btn);

    savedPosition = readSavedPosition();
    refreshStrings();
    restorePosition();
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'zimilPanel');

    btn.addEventListener('click', (event) => {
      // بعد السحب بيجي click عادي — نمنعه عشان الدردشة ما تتفتحش بالخطأ
      if (Date.now() - lastDragEnd < 400) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      togglePanel();
    });
    closeBtn.addEventListener('click', () => {
      panel.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
      btn.focus();
    });
    input.addEventListener('input', () => { countEl.textContent = input.value.length + '/' + MAX; });
    form.addEventListener('submit', (event) => { event.preventDefault(); send(); });
    btn.addEventListener('pointerdown', onPointerDown);
    btn.addEventListener('pointermove', onPointerMove);
    btn.addEventListener('pointerup', onPointerEnd);
    btn.addEventListener('pointercancel', onPointerEnd);
    btn.addEventListener('keydown', onButtonKeydown);
    document.addEventListener('dooz:language', refreshStrings);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && panel.classList.contains('open')) {
        panel.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
        btn.focus();
      }
    });
    window.addEventListener('resize', () => {
      if (savedPosition) restorePosition();
      else {
        const rect = btn.getBoundingClientRect();
        setPosition(rect.left, rect.top);
      }
      positionPanel();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
