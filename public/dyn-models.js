// بيجيب الموبايلات الجديدة (اللي التحديث الأسبوعي أضافها) ويضيفها لقايمة الموديلات.
// لو حصل أي خطأ بيسكت، والموقع بيفضل شغال بالقوايم الثابتة.

(function () {
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  fetch('/api/models')
    .then((r) => r.json())
    .then((j) => {
      let changed = false;
      (j.items || []).forEach((x) => {
        const list = PHONES[x.brand];
        if (!list || !x.model) return;
        if (list.some((m) => norm(m) === norm(x.model))) return;
        // نضيف الموديل قبل آخر خيار (مش لاقي جهازك) عشان يفضل آخر حاجة في القايمة
        list.splice(Math.max(0, list.length - 1), 0, x.model);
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

