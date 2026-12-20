// بيجيب الموبايلات الجديدة (اللي التحديث الأسبوعي أضافها) ويضيفها لقايمة الموديلات.
// لو حصل أي خطأ بيسكت، والموقع بيفضل شغال بالقوايم الثابتة.

(function () {
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  fetch('/api/models')
    .then((r) => r.json())
    .then((j) => {
      let changed = false;
      (j.items || []).forEach((x) => {
        // موديلات ريدمي اللي اتسجلت قديمًا تحت شاومي بتروح لماركة ريدمي المستقلة
        const brand = x.brand === 'Xiaomi' && /^redmi/i.test(String(x.model || '')) ? 'Redmi' : x.brand;
        const list = PHONES[brand];
        if (!list || !x.model) return;
        if (list.some((m) => norm(m) === norm(x.model))) return;
       // بنضيف الموديل في آخر القايمة، و«موديل آخر» بيتضاف بعدها لوحده من index.html
        list.push(x.model);
        changed = true;
      });
      if (!changed || typeof loadModels !== 'function') return;
      const keep = modelEl.value;
      loadModels();
      if (Array.prototype.some.call(modelEl.options, (o) => o.value === keep)) modelEl.value = keep;
      if (typeof updateCard === 'function') updateCard();
    })
    .catch(() => {});
})();

