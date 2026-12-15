/*
 * Description page: lists each scenario's open questions straight from the scenario data
 * (notes.open in js/scenarios.js), so this page and the Design notes never drift apart.
 */
(function () {
  'use strict';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const box = document.getElementById('scenario-points');
  if (!box || !window.AIR || !window.AIR.scenarios) return;
  box.innerHTML = window.AIR.scenarios
    .map((sc, i) => {
      const open = (sc.notes && sc.notes.open) || [];
      const items = open.length
        ? `<ul>${open.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>`
        : '<p>No open questions.</p>';
      return `<h3><a href="scenarios.html#${esc(sc.id)}">${i + 1}. ${esc(sc.title)}</a></h3>${items}`;
    })
    .join('');
})();
