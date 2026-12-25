// ويدجت «اسأل Zimil Ai» — خفيفة ومستقلة: بتبني واجهتها بنفسها وبتكلم /api/zimil-chat بس.
// الأمان: مفيش أي مفاتيح هنا، ومفيش أي اتصال غير مسارنا — الرابط السري على السيرفر بس.
(() => {
  'use strict';

  const MAX = 600;
  const S = {
    ar: {
      title: 'Zimil Ai — المساعد الذكي', welcome: 'أهلاً 👋 اسألني عن أي حاجة — الموقع، تشخيص الموبايلات، أو أي سؤال عام.',
      ph: 'اكتب سؤالك... (600 حرف كحد أقصى)', send: 'إرسال', thinking: 'بيفكر... ⏳',
      errNet: 'حصلت مشكلة في الاتصال. حاول تاني.', errRate: 'الحد المؤقت للزوار — استنى شوية وجرّب تاني 🙏',
      errDown: 'الخدمة نايمة دلوقتي — جرّب بعد شوية 😴', errLong: 'الرسالة أطول من 600 حرف — اختصرها شوية 🙏'
    },
    en: {
      title: 'Zimil Ai — smart assistant', welcome: 'Hi 👋 Ask me anything — the site, phone diagnosis, or any general question.',
      ph: 'Type your question... (max 600 chars)', send: 'Send', thinking: 'Thinking... ⏳',
      errNet: 'Connection problem. Try again.', errRate: 'Guest rate limit — wait a bit and retry 🙏',
      errDown: 'The service is sleeping right now — try again later 😴', errLong: 'Message is over 600 chars — shorten it 🙏'
    }
  };
  const L = () => (String(document.documentElement.lang || 'ar').toLowerCase().startsWith('ar') ? S.ar : S.en);

  const css = `
#zimilBtn{position:fixed;left:16px;bottom:16px;z-index:9999;display:inline-flex;align-items:center;gap:8px;
  padding:12px 20px;border-radius:999px;border:1px solid rgba(34,211,238,.45);cursor:pointer;font:700 15px Tahoma,'Segoe UI',Arial,sans-serif;
  color:#e8edff;background:linear-gradient(135deg,rgba(34,211,238,.9),rgba(139,92,246,.9));box-shadow:0 10px 30px rgba(0,0,0,.45);transition:.2s}
#zimilBtn:hover{transform:translateY(-2px)}
#zimilPanel{position:fixed;left:16px;bottom:76px;z-index:10000;width:340px;max-width:calc(100vw - 32px);height:460px;max-height:calc(100vh - 110px);
  display:none;flex-direction:column;border-radius:18px;overflow:hidden;color:#e8edff;
  background:rgba(13,19,40,.97);border:1px solid rgba(120,150,255,.25);box-shadow:0 24px 70px rgba(0,0,0,.55);
  font:14px/1.9 Tahoma,'Segoe UI',Arial,sans-serif}
#zimilPanel.open{display:flex}
.z-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;
  background:linear-gradient(135deg,rgba(34,211,238,.18),rgba(139,92,246,.18));border-bottom:1px solid rgba(120,150,255,.18)}
.z-head b{font-size:14.5px}
.z-close{background:none;border:none;color:#93a0c9;font-size:18px;cursor:pointer;padding:2px 8px}
.z-msgs{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px}
.z-b{max-width:86%;padding:9px 13px;border-radius:14px;white-space:pre-wrap;word-break:break-word}
.z-bot{background:rgba(34,211,238,.12);border:1px solid rgba(34,211,238,.22);align-self:flex-start}
.z-me{background:rgba(139,92,246,.22);border:1px solid rgba(139,92,246,.35);align-self:flex-end}
.z-err{background:rgba(244,114,182,.12);border:1px solid rgba(244,114,182,.3);align-self:flex-start;color:#f9a8d4}
.z-form{display:flex;align-items:center;gap:8px;padding:10px;border-top:1px solid rgba(120,150,255,.18)}
.z-form input{flex:1;padding:10px 12px;border-radius:12px;border:1px solid rgba(120,150,255,.25);
  background:rgba(8,12,30,.8);color:#e8edff;font:14px Tahoma,'Segoe UI',Arial,sans-serif;outline:none}
.z-form input:focus{border-color:rgba(34,211,238,.6)}
.z-send{padding:10px 16px;border-radius:12px;border:none;cursor:pointer;font:700 14px Tahoma,'Segoe UI',Arial,sans-serif;
  color:#06101f;background:linear-gradient(135deg,#22d3ee,#8b5cf6)}
.z-send:disabled{opacity:.5;cursor:not-allowed}
.z-count{font-size:11px;color:#93a0c9;text-align:center;padding:0 10px 6px}
`;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  let built = false, btn, panel, msgs, input, sendBtn, countEl;

  function build() {
    if (built) return;
    built = true;
    const st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);

    btn = el('button', null, '✨ اسأل Zimil Ai');
    btn.id = 'zimilBtn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'اسأل Zimil Ai');

    panel = el('div');
    panel.id = 'zimilPanel';
    const head = el('div', 'z-head');
    const title = el('b', null, L().title);
    const close = el('button', 'z-close', '✕');
    close.type = 'button';
    head.appendChild(title);
    head.appendChild(close);

    msgs = el('div', 'z-msgs');
    const form = el('form', 'z-form');
    input = el('input');
    input.type = 'text';
    input.maxLength = MAX;
    input.placeholder = L().ph;
    input.setAttribute('aria-label', L().ph);
    sendBtn = el('button', 'z-send', L().send);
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

    const welcome = el('div', 'z-b z-bot', L().welcome);
    msgs.appendChild(welcome);

    btn.addEventListener('click', () => {
      panel.classList.toggle('open');
      if (panel.classList.contains('open')) input.focus();
    });
    close.addEventListener('click', () => panel.classList.remove('open'));
    input.addEventListener('input', () => { countEl.textContent = input.value.length + '/' + MAX; });
    form.addEventListener('submit', (e) => { e.preventDefault(); send(); });
  }

  function bubble(cls, text) {
    const b = el('div', 'z-b ' + cls, text);
    msgs.appendChild(b);
    msgs.scrollTop = msgs.scrollHeight;
    return b;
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
    const wait = bubble('z-bot', T.thinking);
    try {
      const res = await fetch('/api/zimil-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });
      const j = await res.json().catch(() => null);
      wait.remove();
      if (res.ok && j && j.reply) {
        bubble('z-bot', j.reply);
      } else {
        const code = j && j.code;
        const msg = code === 'rate' ? T.errRate : code === 'down' ? T.errDown : code === 'too_long' ? T.errLong : (j && j.error) || T.errNet;
        bubble('z-err', msg);
      }
    } catch (_) {
      wait.remove();
      bubble('z-err', T.errNet);
    }
    sendBtn.disabled = false;
    input.focus();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
