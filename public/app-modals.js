/* الجزء الثالث: نوافذ الاقتراح والموديل الناقص والمشكلة ماتحلتش واتحلت */

async function sendFeedback(payload, statusEl, sendButton, onDone) {
  statusEl.className = 'status';
  statusEl.textContent = 'جاري الإرسال...';
  sendButton.disabled = true;
  try {
    const res = await fetch('/api/feedback', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok || data.error) {
      statusEl.className = 'status err';
      statusEl.textContent = data.error && data.error !== 'تعذر الإرسال' ? data.error : 'حصلت مشكلة في الإرسال، جرب تاني.';
      sendButton.disabled = false;
      return;
    }
    statusEl.className = 'status ok';
    statusEl.textContent = 'تم الإرسال، شكرًا ليك.';
    setTimeout(() => { sendButton.disabled = false; onDone(); }, 1200);
  } catch (e) {
    statusEl.className = 'status err';
    statusEl.textContent = 'حصلت مشكلة في الاتصال، جرب تاني.';
    sendButton.disabled = false;
  }
}

// بيرجّع open وclose، والزرار اللي بيفتحها اختياري (بند 22: ممكن تتفتح من دالة مباشرة)
function bindModal(openBtn, backId, cancelId, onOpen, onClose) {
  const back = document.getElementById(backId);
  const open = () => { if (onOpen) onOpen(); back.classList.add('open'); };
  const close = () => { back.classList.remove('open'); if (onClose) onClose(); };
  if (openBtn) openBtn.addEventListener('click', open);
  document.getElementById(cancelId).addEventListener('click', close);
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  return { back, open, close };
}

// 1) مش لاقي جهازك: بتتفتح من القوايم عن طريق openMissing()
const mm = bindModal(null, 'modalMissing', 'mmCancel', () => {
  const b = document.getElementById('mmBrand');
  if (brandEl.value === MISSING_VALUE || brandEl.value === OTHER_VALUE) b.value = '';
  else if (!b.value) b.value = brandEl.value;
  document.getElementById('mmStatus').textContent = '';
}, () => {
  // لو قفل النموذج وهو لسه مختار "مش لاقي جهازك" نرجّعه لأول ماركة عشان ما يفضلش عالق
  if (isMissingSelected()) { brandEl.selectedIndex = 0; loadModels(); }
});
document.getElementById('mmSend').addEventListener('click', () => {
  const model = document.getElementById('mmModel').value.trim();
  const st = document.getElementById('mmStatus');
  if (!model) { st.className = 'status err'; st.textContent = 'اكتب اسم الموديل أولًا.'; return; }
  sendFeedback({
    type: 'missing-model',
    brand: document.getElementById('mmBrand').value.trim(),
    model,
    message: document.getElementById('mmMsg').value.trim(),
    contact: document.getElementById('mmContact').value.trim()
  }, st, document.getElementById('mmSend'), () => {
    ['mmModel', 'mmMsg', 'mmContact'].forEach((id) => { document.getElementById(id).value = ''; });
    mm.close();
  });
});

// 2) اقتراح لتطوير الموقع (زرار الصفحة الرئيسية + زرار شريط الشات)
const ms = bindModal(document.getElementById('suggestBtn'), 'modalSuggest', 'msCancel', () => {
  document.getElementById('msStatus').textContent = '';
});
const sg2 = document.getElementById('suggestBtn2');
if (sg2) sg2.addEventListener('click', ms.open);
document.getElementById('msSend').addEventListener('click', () => {
  const message = document.getElementById('msMsg').value.trim();
  const st = document.getElementById('msStatus');
  if (!message) { st.className = 'status err'; st.textContent = 'اكتب اقتراحك أولًا.'; return; }
  sendFeedback({
    type: 'suggestion', message, contact: document.getElementById('msContact').value.trim()
  }, st, document.getElementById('msSend'), () => {
    ['msMsg', 'msContact'].forEach((id) => { document.getElementById(id).value = ''; });
    ms.close();
  });
});

// نتيجة الحالة بضغطة زرار (بتتسجل في الـ KV من غير أي بيانات شخصية)
function sendOutcome(signal, solution) {
  fetch('/api/outcome', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ signal, learn, solution: solution || '', brand: info.brand, model: info.model, os: info.os, fault: info.fault })
  }).then((r) => r.json()).then((j) => { if (j && j.learn) learn = j.learn; }).catch(() => {});
}

// 3) المشكلة ماتحلتش معايا (تبعت المحادثة كاملة)
const mu = bindModal(unsolvedBtn, 'modalUnsolved', 'muCancel', () => {
  document.getElementById('muStatus').textContent = '';
  sendOutcome('unsolved');
});
document.getElementById('muSend').addEventListener('click', () => {
  sendFeedback({
    type: 'unsolved',
    brand: info.brand || '',
    model: info.model || '',
    message: document.getElementById('muMsg').value.trim(),
    contact: document.getElementById('muContact').value.trim(),
    conversation: buildConversation(6000)
  }, document.getElementById('muStatus'), document.getElementById('muSend'), () => {
    ['muMsg', 'muContact'].forEach((id) => { document.getElementById(id).value = ''; });
    mu.close();
  });
});

// 4) اتحلت: بتفتح نافذة "قولّنا إيه اللي حلها؟"
function markSolved(text) {
  if (solvedSent) return;
  solvedSent = true;
  sendOutcome('solved', text || '');
  const sp = solvedBtn.querySelector('span');
  if (sp) sp.textContent = T.solvedDone;
  solvedBtn.disabled = true;
}
// تخطي أو قفل النافذة من غير كتابة = اتحلت من غير تفاصيل
const sv = bindModal(solvedBtn, 'modalSolved', 'svSkip', () => {
  document.getElementById('svStatus').textContent = '';
}, () => markSolved(''));
document.getElementById('svSend').addEventListener('click', () => {
  const t = document.getElementById('svMsg').value.trim();
  const st = document.getElementById('svStatus');
  markSolved(t);
  st.className = 'status ok';
  st.textContent = 'تم الإرسال، شكرًا ليك.';
  setTimeout(() => { sv.close(); st.textContent = ''; document.getElementById('svMsg').value = ''; }, 900);
});
