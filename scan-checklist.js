// Compact check-off list of the products to scan (scan page and phone).
// items: [{ key, name, code, scanned, required, skipped, note, soldOut }]
// render() returns the list's HTML. mount() puts it in a container and, when
// the same products are already shown, updates those rows in place so the
// progress ring, tick, strike-through and pips animate on each scan.
window.JGScanChecklist = (() => {
  const escapeHtml = (value) => String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#039;');

  const check = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  // Track, progress arc, fill and tick; the scan page styles draw this ring.
  const ring = '<svg class="jg-check-ring" viewBox="0 0 28 28" aria-hidden="true">'
    + '<circle class="jg-ring-track" cx="14" cy="14" r="11"/>'
    + '<circle class="jg-ring-arc" cx="14" cy="14" r="11" transform="rotate(-90 14 14)"/>'
    + '<circle class="jg-ring-fill" cx="14" cy="14" r="11"/>'
    + '<path class="jg-ring-tick" d="m9.2 14.3 3.2 3.1 6.4-6.6"/></svg>';

  const render = (items, options = {}) => {
    const flashKey = options.flashKey || '';
    if (!items.length) return `<p class="jg-checklist-empty">${escapeHtml(options.empty || 'No products to scan.')}</p>`;
    return `<ol class="jg-checklist">${items.map((item, index) => {
      const required = Math.max(0, Number(item.required || 0));
      const scanned = Math.min(required, Math.max(0, Number(item.scanned || 0)));
      const complete = required > 0 && scanned >= required;
      const progress = required > 0 ? scanned / required : 0;
      const pips = required > 1 && required <= 8
        ? `<span class="jg-check-pips" aria-hidden="true">${Array.from({ length: required }, (_unused, pip) => `<i class="${pip < scanned ? 'is-on' : ''}"></i>`).join('')}</span>`
        : '';
      // Names and plain SKU / barcode codes are never translated; the
      // "Order X → scan Y" line is (the language layer has a pattern for it).
      const code = String(item.code ?? '');
      const codeLock = /^Order \S+ → scan \S+$/.test(code) ? '' : ' data-no-i18n';
      const classes = ['jg-check', complete ? 'is-complete' : '', scanned > 0 && !complete ? 'is-partial' : '',
        item.soldOut ? 'is-sold-out' : '', flashKey && item.key === flashKey ? 'is-flash' : ''].filter(Boolean).join(' ');
      return `
        <li class="${classes}" data-key="${escapeHtml(item.key)}" style="--jg-progress:${progress.toFixed(3)};--jg-index:${index}" aria-label="${escapeHtml(`${item.name}: ${scanned} of ${required} scanned`)}">
          <span class="jg-check-box" style="--jg-progress:${progress.toFixed(3)}">${ring}${complete ? check : ''}</span>
          <span class="jg-check-text">
            <strong data-no-i18n>${escapeHtml(item.name)}<i class="jg-check-strike" aria-hidden="true"></i></strong>
            <small><span${codeLock}>${escapeHtml(code)}</span>${item.skipped ? ' · <span>Skip Scan</span>' : ''}</small>
            ${item.soldOut ? '<em class="jg-check-alert"><b>SOLD OUT</b> Stock is 0 · Update PO amount received</em>' : ''}
            ${item.note ? `<em class="jg-check-note">${escapeHtml(item.note)}</em>` : ''}
          </span>
          <span class="jg-check-count">${pips}<b>${scanned}<span>/${required}</span></b></span>
        </li>`;
    }).join('')}</ol>`;
  };

  // The page may show text in Bahasa Indonesia; what is on screen already
  // matches when it equals the English source or its translation.
  const shown = (current, english) => current === english
    || (window.StoreOpsI18n?.t ? current === window.StoreOpsI18n.t(english) : false);

  // Make `from` look like `to` while keeping every element that is still there.
  const morph = (from, to) => {
    if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName) {
      from.replaceWith(to.cloneNode(true));
      return;
    }
    if (from.nodeType === Node.TEXT_NODE) {
      if (!shown(from.data, to.data)) from.data = to.data;
      return;
    }
    if (from.nodeType !== Node.ELEMENT_NODE) return;
    Array.from(from.attributes).forEach(({ name }) => {
      if (!to.hasAttribute(name)) from.removeAttribute(name);
    });
    Array.from(to.attributes).forEach(({ name, value }) => {
      const current = from.getAttribute(name);
      if (current === null || !shown(current, value)) from.setAttribute(name, value);
    });
    const current = Array.from(from.childNodes);
    const next = Array.from(to.childNodes);
    next.forEach((child, index) => {
      if (current[index]) morph(current[index], child);
      else from.appendChild(child.cloneNode(true));
    });
    current.slice(next.length).forEach((child) => child.remove());
  };

  const mount = (container, items, options = {}) => {
    if (!container) return;
    const html = render(items, options);
    const list = container.querySelector(':scope > ol.jg-checklist');
    const keys = items.map((item) => String(item.key ?? ''));
    const rows = list ? Array.from(list.children) : [];
    const sameRows = Boolean(list) && container.children.length === 1 && rows.length === keys.length
      && rows.every((row, index) => row.getAttribute('data-key') === keys[index]);
    if (!sameRows) {
      container.innerHTML = html;
      container.jgFlashId = options.flashId;
      return;
    }
    const fresh = document.createElement('div');
    fresh.innerHTML = html;
    const nextList = fresh.querySelector('ol.jg-checklist');
    if (!nextList) {
      container.innerHTML = html;
      return;
    }
    morph(list, nextList);
    // A new accepted scan replays the row's flash even if it was still flashing.
    if (options.flashKey && options.flashId !== container.jgFlashId) {
      const row = rows[keys.indexOf(String(options.flashKey))];
      if (row) {
        row.classList.remove('is-flash');
        void row.offsetWidth;
        row.classList.add('is-flash');
      }
    }
    container.jgFlashId = options.flashId;
  };

  return { render, mount };
})();
