document.addEventListener('DOMContentLoaded', () => {
  const root = document.querySelector('[data-invoice-printer]');
  if (!root) return;

  const lookupEndpoint = root.dataset.orderLookupEndpoint || '../api/order-lookup/';
  const invoiceLayout = window.JGInvoicePrintLayout;
  const orderForm = document.querySelector('[data-invoice-order-form]');
  const profileForm = document.querySelector('[data-profile-search-form]');
  const orderPreview = document.querySelector('[data-invoice-order-preview]');
  const profileResults = document.querySelector('[data-profile-search-results]');
  const printStage = document.querySelector('[data-universal-invoice-print-stage]');
  const orderError = document.querySelector('[data-invoice-printer-error]');
  const profileError = document.querySelector('[data-profile-search-error]');

  let activeOrder = null;
  let printCleanupTimer = 0;

  const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

  const moneyValue = (value) => {
    const number = Number(value || 0);
    return Number.isFinite(number) ? number : 0;
  };

  const formatCurrency = (value, currency = 'IDR') => new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: String(currency || 'IDR').toUpperCase(),
    maximumFractionDigits: 0
  }).format(moneyValue(value));

  const formatQuantity = (value) => {
    const number = Number(value || 0);
    return Number.isFinite(number) ? number.toLocaleString('id-ID', { maximumFractionDigits: 2 }) : '0';
  };

  const setError = (node, message = '') => {
    if (!node) return;
    node.hidden = message === '';
    node.textContent = message;
  };

  const readJsonResponse = async (response, fallbackMessage) => {
    const text = await response.text();
    if (text.trim() === '') {
      throw new Error(`${fallbackMessage} Empty response from server.`);
    }
    const payload = JSON.parse(text);
    if (!response.ok || payload.ok === false) {
      throw new Error(payload.error || fallbackMessage);
    }
    return payload;
  };

  const requestJson = async (url, fallbackMessage) => {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    return readJsonResponse(response, fallbackMessage);
  };

  const orderCustomerLabel = (order) => {
    const customer = order?.customer || {};
    return customer.name || customer.username || customer.phone || customer.email || customer.address || 'Customer';
  };

  const finishInvoicePrint = () => {
    window.clearTimeout(printCleanupTimer);
    printCleanupTimer = 0;
    document.body.classList.remove('is-walkins-printing');
  };

  const printActiveOrder = async () => {
    if (!activeOrder || !invoiceLayout || !printStage) {
      setError(orderError, 'Invoice print layout is not available.');
      return;
    }
    setError(orderError, '');
    try {
      invoiceLayout.renderInvoice(printStage, invoiceLayout.saleFromUniversalOrder(activeOrder), { logoRoot: '../' });
      await invoiceLayout.waitForAssets(printStage);
      document.body.classList.add('is-walkins-printing');
      window.focus();
      window.print();
      printCleanupTimer = window.setTimeout(finishInvoicePrint, 10000);
    } catch (error) {
      finishInvoicePrint();
      setError(orderError, error instanceof Error ? error.message : 'Unable to print invoice.');
    }
  };

  const renderOrder = (order) => {
    activeOrder = order;
    if (!orderPreview) return;
    const source = order.source || {};
    const customer = order.customer || {};
    const revenue = order.revenue || {};
    const items = Array.isArray(order.items) ? order.items : [];
    const currency = revenue.currency || 'IDR';
    const rows = items.length ? items.map((item) => `
      <tr>
        <td><strong${item.name || item.sku ? ' data-no-i18n' : ''}>${escapeHtml(item.name || item.sku || 'Order item')}</strong><small data-no-i18n>${escapeHtml(item.sku || '')}</small></td>
        <td>${escapeHtml(formatQuantity(item.quantity))}</td>
        <td>${escapeHtml(formatCurrency(item.unit_price, currency))}</td>
        <td>${escapeHtml(formatCurrency(item.line_total, currency))}</td>
      </tr>
    `).join('') : '<tr><td colspan="4" class="admin-empty">No items found.</td></tr>';

    orderPreview.innerHTML = `
      <article class="admin-invoice-order-card">
        <header>
          <div>
            <span>${escapeHtml(source.label || 'Order')}</span>
            <h3 data-no-i18n>${escapeHtml(order.order_id || '')}</h3>
          </div>
          <button type="button" class="admin-primary-btn" data-print-universal-invoice>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V5h10v4M7 17H6a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-1M8 14h8v6H8z"/></svg>
            <span>Print Invoice</span>
          </button>
        </header>
        <section class="admin-invoice-order-meta">
          <div><span>Customer</span><strong${orderCustomerLabel(order) !== 'Customer' ? ' data-no-i18n' : ''}>${escapeHtml(orderCustomerLabel(order))}</strong></div>
          <div><span>Phone</span><strong data-no-i18n>${escapeHtml(customer.phone || '-')}</strong></div>
          <div><span>Status</span><strong>${escapeHtml(order.status || '-')}</strong></div>
          <div><span>Total</span><strong>${escapeHtml(formatCurrency(revenue.total || revenue.gross || 0, currency))}</strong></div>
        </section>
        <div class="admin-table-wrap">
          <table class="admin-table admin-invoice-order-items">
            <thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </article>
    `;
  };

  const lookupOrder = async (orderId) => {
    const payload = await requestJson(`${lookupEndpoint}?${new URLSearchParams({ action: 'order', order_id: orderId }).toString()}`, 'Order lookup failed.');
    renderOrder(payload.order || {});
  };

  const renderProfiles = (profiles) => {
    if (!profileResults) return;
    if (!profiles.length) {
      profileResults.innerHTML = '<p class="admin-empty">No matching order profiles.</p>';
      return;
    }
    profileResults.innerHTML = profiles.map((profile) => {
      const customer = profile.customer || {};
      const orders = Array.isArray(profile.orders) ? profile.orders : [];
      const profileName = customer.name || customer.username || customer.phone || customer.address || '';
      return `
        <article class="admin-profile-result">
          <header>
            <div>
              <strong${profileName ? ' data-no-i18n' : ''}>${escapeHtml(profileName || 'Customer')}</strong>
              <span>${escapeHtml(profile.order_count || orders.length)} order${Number(profile.order_count || orders.length) === 1 ? '' : 's'} · ${escapeHtml(formatCurrency(profile.total_revenue || 0))}</span>
            </div>
          </header>
          <div class="admin-profile-order-list">
            ${orders.map((order) => `
              <button type="button" class="admin-profile-order-row" data-profile-order-id="${escapeHtml(order.order_id || '')}">
                <span><strong data-no-i18n>${escapeHtml(order.order_id || '')}</strong><small>${escapeHtml(order.source?.label || '')}</small></span>
                <span>${escapeHtml(formatCurrency(order.total || 0, order.currency || 'IDR'))}</span>
              </button>
            `).join('')}
          </div>
        </article>
      `;
    }).join('');
  };

  orderForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError(orderError, '');
    const formData = new FormData(orderForm);
    const orderId = String(formData.get('order_id') || '').trim();
    if (!orderId) return;
    if (orderPreview) orderPreview.innerHTML = '<p class="admin-empty is-loading">Loading order.</p>';
    try {
      await lookupOrder(orderId);
    } catch (error) {
      activeOrder = null;
      if (orderPreview) orderPreview.innerHTML = '<p class="admin-empty">Order not loaded.</p>';
      setError(orderError, error instanceof Error ? error.message : 'Order lookup failed.');
    }
  });

  profileForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError(profileError, '');
    const formData = new FormData(profileForm);
    const query = String(formData.get('query') || '').trim();
    if (!query) return;
    if (profileResults) profileResults.innerHTML = '<p class="admin-empty is-loading">Searching orders.</p>';
    try {
      const payload = await requestJson(`${lookupEndpoint}?${new URLSearchParams({ action: 'profile_search', query }).toString()}`, 'Profile search failed.');
      renderProfiles(Array.isArray(payload.profiles) ? payload.profiles : []);
    } catch (error) {
      if (profileResults) profileResults.innerHTML = '<p class="admin-empty">Search failed.</p>';
      setError(profileError, error instanceof Error ? error.message : 'Profile search failed.');
    }
  });

  profileResults?.addEventListener('click', async (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-profile-order-id]') : null;
    if (!(button instanceof HTMLButtonElement)) return;
    const orderId = button.dataset.profileOrderId || '';
    if (!orderId) return;
    const input = orderForm?.querySelector('input[name="order_id"]');
    if (input instanceof HTMLInputElement) input.value = orderId;
    orderForm?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });

  orderPreview?.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-print-universal-invoice]') : null;
    if (!(button instanceof HTMLButtonElement)) return;
    printActiveOrder();
  });

  window.addEventListener('afterprint', finishInvoicePrint);
  window.addEventListener('focus', () => {
    if (!window.matchMedia || !window.matchMedia('print').matches) finishInvoicePrint();
  });

  const initialParams = new URLSearchParams(window.location.search);
  const initialOrderId = String(initialParams.get('order_id') || initialParams.get('order') || '').trim();
  if (initialOrderId) {
    const input = orderForm?.querySelector('input[name="order_id"]');
    if (input instanceof HTMLInputElement) input.value = initialOrderId;
    if (orderPreview) orderPreview.innerHTML = '<p class="admin-empty is-loading">Loading order.</p>';
    lookupOrder(initialOrderId)
      .then(() => {
        if (initialParams.get('print') === '1') return printActiveOrder();
        return undefined;
      })
      .catch((error) => {
        activeOrder = null;
        if (orderPreview) orderPreview.innerHTML = '<p class="admin-empty">Order not loaded.</p>';
        setError(orderError, error instanceof Error ? error.message : 'Order lookup failed.');
      });
  }
});
