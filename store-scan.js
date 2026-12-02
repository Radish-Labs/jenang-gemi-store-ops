document.addEventListener('DOMContentLoaded', async () => {
  const root = document.querySelector('[data-store-scan]');
  if (!root) return;

  const ordersStorageKey = 'jg-store-live-orders';
  const activeOrderStorageKey = 'jg-store-active-order-id';
  const pendingScanQueueStorageKey = 'jg-store-pending-scan-queues-v1';
  const skuCatalogStorageKey = 'jg-store-sku-catalog';
  const scanBridgeEndpoint = '../../api/scan-bridge/';
  const scanSerialEndpoint = '../../api/scan-serial/';
  const skuDbEndpoint = '../../api/sku-db/';
  const ordersEndpoint = '../../api/orders-v2/';
  const mobileScannerEndpoint = '../../api/mobile-scanner/';
  const scanFlushDelayMs = 30000;
  const orderIdNode = document.querySelector('[data-scan-order-id]');
  const scanError = document.querySelector('[data-scan-error]');
  const scanList = document.querySelector('[data-scan-list]');
  const scanProgress = document.querySelector('[data-scan-progress]');
  const scanStatus = document.querySelector('[data-scan-status]');
  const syncStatus = document.querySelector('[data-sync-status]');
  const stockWarning = document.querySelector('[data-stock-warning]');
  const stockWarningProducts = document.querySelector('[data-stock-warning-products]');
  const stockWarningDismiss = document.querySelector('[data-stock-warning-dismiss]');
  const mobileScannerStatus = document.querySelector('[data-mobile-scanner-status]');
  const mobileScannerRow = document.querySelector('[data-mobile-scanner-row]');
  const mobileScannerUseUsb = document.querySelector('[data-mobile-scanner-use-usb]');
  const scanBar = document.querySelector('[data-scan-bar]');
  const orderMetaNode = document.querySelector('[data-scan-order-meta]');
  const scanComplete = document.querySelector('[data-scan-complete]');
  const scanCompleteLink = document.querySelector('[data-scan-complete-link]');
  const scannerModeKey = 'jg-store-scanner-mode';
  // On a phone, scan with its own camera (the label then prints on the computer).
  const isPhoneDevice = Boolean(window.JGStoreDevice?.isPhone());
  const phoneModeOn = () => {
    try { return window.localStorage.getItem(scannerModeKey) === 'phone'; } catch (_error) { return false; }
  };

  const escapeHtml = (value) => String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

  const readOrders = () => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(ordersStorageKey) || '[]');
      return Array.isArray(stored) ? stored : [];
    } catch (_error) {
      return [];
    }
  };

  const writeOrders = (orders) => {
    try {
      window.localStorage.setItem(ordersStorageKey, JSON.stringify(orders));
    } catch (_error) {
      // Scanning can continue for this page load without persistence.
    }
  };

  const params = new URLSearchParams(window.location.search);
  let orderId = params.get('order') || '';
  if (!orderId) {
    try { orderId = window.sessionStorage.getItem(activeOrderStorageKey) || ''; } catch (_error) { /* Storage is optional. */ }
  }
  let handoffOrder = null;
  if (params.get('handoff')) {
    if (orderIdNode) orderIdNode.textContent = 'Loading order…';
    try {
      handoffOrder = await window.JGStoreScanHandoff.load(params, ordersEndpoint);
    } catch (error) {
      if (orderIdNode) orderIdNode.textContent = 'Unable to load order';
      const errorNode = document.querySelector('[data-scan-error]');
      if (errorNode) {
        errorNode.textContent = error instanceof Error ? error.message : 'Reload this page to retry.';
        errorNode.hidden = false;
      }
      return;
    }
  }
  const orders = readOrders();
  const order = handoffOrder || orders.find((item) => item && String(item.id || '') === orderId) || null;
  // Start downloading the shipping label while scanning, so it is ready the
  // moment printing starts (the server keeps it for 10 minutes). The answer
  // is ignored here; a failure just means the label page fetches it itself.
  if (order) {
    window.setTimeout(() => {
      const label = new URLSearchParams({ shipping_label: '1', order: String(order.id || '') });
      const platform = String(order.platform || 'shopee').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
      const account = String(params.get('account') || order.sourceAccountKey || '');
      const packageNumber = String(order.packageNumber || order.package_number || '');
      label.set('platform', platform);
      if (account) label.set('account', account);
      if (packageNumber) label.set('package', packageNumber);
      fetch(`../../api/orders-v2/?${label}`, { credentials: 'same-origin', priority: 'low' })
        .then((response) => response.body?.cancel?.())
        .catch(() => {});
    }, 400);
  }
  const scans = new Map();
  let scanBuffer = '';
  let scanBufferTimer = 0;
  let printRedirecting = false;
  let scannerSettings = { baud_rate: 9600 };
  let serialPort = null;
  let serialReader = null;
  let serialReadBuffer = '';
  let serverSerialTimer = 0;
  let serverSerialErrorShown = false;
  let lastScanKey = '';
  let lastAcceptedSku = '';
  let lastAcceptedAt = 0;
  let lastScanAt = 0;
  let pendingScanEvents = [];
  let activeFlushBatch = [];
  let flushTimer = 0;
  let flushingScans = false;
  let scanCompletedOnServer = false;
  let scanCompletionQueued = false;
  let claimSynced = false;
  let claimSyncPromise = null;
  let stockRowsByCode = new Map();
  let soldOutByScanSku = new Map();
  let soldOutSignature = '';
  let dismissedSoldOutSignature = '';
  let stockRefreshPromise = null;

  if (orderIdNode) orderIdNode.textContent = order?.id || 'Order missing';

  const scanCountFor = (sku) => Number(scans.get(sku) || 0);
  const scanSkuFor = (item) => String(item.scanSku || item.sku || '');
  const scanQuantityFor = (item) => Number(item.scanQuantity || item.quantity || 0);
  const skipScanFor = (item) => Boolean(item.skipScan || item.skip_scan);
  const skipQuantityFor = (item) => Number(item.skipQuantity || (skipScanFor(item) ? scanQuantityFor(item) : 0));
  const manualQuantityFor = (item) => Math.max(0, scanQuantityFor(item) - skipQuantityFor(item));
  const readJsonResponse = async (response, fallbackMessage) => {
    const text = await response.text();
    if (text.trim() === '') {
      throw new Error(`${fallbackMessage} Empty response from ${response.url || 'server'}. HTTP ${response.status}.`);
    }
    try {
      return JSON.parse(text);
    } catch (_error) {
      const preview = text.replace(/\s+/g, ' ').trim().slice(0, 220);
      throw new Error(`${fallbackMessage} Expected JSON but got HTTP ${response.status}: ${preview || 'no response body'}`);
    }
  };
  const serverCanSeeLocalUsb = () => {
    const host = window.location.hostname;
    return host === ''
      || host === 'localhost'
      || host === '127.0.0.1'
      || host === '::1'
      || /^10\./.test(host)
      || /^192\.168\./.test(host)
      || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  };
  const sourceSkusFor = (item) => {
    if (Array.isArray(item.sourceSkus)) return item.sourceSkus;
    const sku = String(item.sku || '').trim();
    return sku ? [sku] : [];
  };
  const sourceBarcodesFor = (item) => {
    if (Array.isArray(item.sourceBarcodes)) return item.sourceBarcodes;
    const barcode = String(item.barcode || '').trim();
    return barcode ? [barcode] : [];
  };

  const stockCode = (value) => String(value || '').trim().toUpperCase();

  const stockCandidatesFor = (item) => Array.from(new Set([
    ...sourceSkusFor(item),
    item.sku,
    item.tag
  ].map(stockCode).filter(Boolean)));

  const readCachedStockRows = () => {
    try {
      const cached = JSON.parse(window.localStorage.getItem(skuCatalogStorageKey) || 'null');
      const rows = Array.isArray(cached) ? cached : (Array.isArray(cached?.items) ? cached.items : []);
      const orderRows = Array.isArray(order?.items) ? order.items : [];
      return rows.concat(orderRows).filter((row) => row && typeof row === 'object');
    } catch (_error) {
      return [];
    }
  };

  const stockQuantityForRow = (row) => {
    const value = row.current_stock ?? row.currentStock;
    if (value === '' || value === null || typeof value === 'undefined') return null;
    const quantity = Number(value);
    return Number.isFinite(quantity) ? quantity : null;
  };

  const applyStockRows = (rows) => {
    const nextRowsByCode = new Map();
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      if (!row || typeof row !== 'object' || stockQuantityForRow(row) === null) return;
      [row.sku, row.tag].map(stockCode).filter(Boolean).forEach((code) => {
        if (!nextRowsByCode.has(code)) nextRowsByCode.set(code, row);
      });
    });

    stockRowsByCode = nextRowsByCode;
    const nextSoldOut = new Map();
    scanItems().forEach((item) => {
      const rowsForItem = Array.from(new Set(stockCandidatesFor(item)
        .map((code) => stockRowsByCode.get(code))
        .filter(Boolean)));
      const soldOutRows = rowsForItem.filter((row) => Number(stockQuantityForRow(row)) <= 0);
      if (!soldOutRows.length) return;
      nextSoldOut.set(scanSkuFor(item), {
        name: String(item.productName || item.scanProductName || scanSkuFor(item) || 'Order product'),
        skus: Array.from(new Set(soldOutRows.map((row) => stockCode(row.sku || row.tag)).filter(Boolean)))
      });
    });

    const nextSignature = Array.from(nextSoldOut.values())
      .flatMap((alert) => alert.skus)
      .sort()
      .join('|');
    if (!nextSignature) dismissedSoldOutSignature = '';
    soldOutByScanSku = nextSoldOut;
    soldOutSignature = nextSignature;
    render();
  };

  const stockWarningRequiresDismissal = () => Boolean(
    soldOutSignature && soldOutSignature !== dismissedSoldOutSignature
  );

  const renderStockWarning = () => {
    if (!stockWarning) return;
    const requiresDismissal = stockWarningRequiresDismissal();
    stockWarning.hidden = !requiresDismissal;
    if (!requiresDismissal) return;
    const names = Array.from(soldOutByScanSku.values()).map((alert) => alert.name);
    if (stockWarningProducts) {
      stockWarningProducts.textContent = `${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} sold out (stock 0).`;
    }
  };

  const refreshStockInBackground = () => {
    if (!order || stockRefreshPromise) return stockRefreshPromise;
    stockRefreshPromise = fetch(skuDbEndpoint, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' }
    })
      .then((response) => readJsonResponse(response, 'Unable to refresh inventory.').then((payload) => {
        if (!response.ok) throw new Error(payload.error || 'Unable to refresh inventory.');
        applyStockRows(payload.database?.skus || []);
        return true;
      }))
      .catch(() => false)
      .finally(() => {
        stockRefreshPromise = null;
      });
    return stockRefreshPromise;
  };

  const normalizeSourceKey = (value) => String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 80);

  const sourceKeyFromOrder = (targetOrder) => {
    const platform = normalizeSourceKey(targetOrder?.platform || '');
    const accountKey = normalizeSourceKey(targetOrder?.sourceAccountKey || targetOrder?.account_key || '');
    if (accountKey) return accountKey;
    if (platform === 'partner') {
      const partnerCode = normalizeSourceKey(targetOrder?.partnerCode || targetOrder?.partner_code || targetOrder?.account || '');
      return `partner-${partnerCode || 'unknown'}`;
    }
    const account = normalizeSourceKey(targetOrder?.account || '');
    return account || platform || 'default';
  };

  const orderActionPayload = (action, extra = {}) => ({
    action,
    order_id: String(order?.id || orderId || ''),
    source_platform: normalizeSourceKey(order?.platform || ''),
    source_account: sourceKeyFromOrder(order),
    ...extra
  });

  const postOrderAction = async (action, extra = {}, options = {}) => {
    const response = await fetch(ordersEndpoint, {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: Boolean(options.keepalive),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(orderActionPayload(action, extra))
    });
    const payload = await readJsonResponse(response, 'Unable to sync scan activity.');
    if (!response.ok || payload.ok === false) {
      throw new Error(payload.error || 'Unable to sync scan activity.');
    }
    return payload;
  };

  const scanQueueKey = () => [
    normalizeSourceKey(order?.platform || ''),
    sourceKeyFromOrder(order),
    String(order?.id || orderId || '')
  ].join('\u0000');

  const readPendingScanQueues = () => {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(pendingScanQueueStorageKey) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_error) {
      return {};
    }
  };

  const writePendingScanQueues = (queues) => {
    try {
      window.localStorage.setItem(pendingScanQueueStorageKey, JSON.stringify(queues));
    } catch (_error) {
      // Scan state remains in memory for this page load.
    }
  };

  const consolidateScanItems = (items) => {
    const grouped = new Map();
    (items || []).forEach((item) => {
      const scanSku = scanSkuFor(item);
      const scanBarcode = String(item.scanBarcode || item.barcode || scanSku);
      const key = scanSku || scanBarcode || String(item.productName || item.scanProductName || '');
      const quantity = Number(item.quantity || 0);
      const scanQuantity = scanQuantityFor(item);
      const skipQuantity = skipScanFor(item) ? scanQuantity : 0;
      if (!key) return;

      const sourceSku = String(item.sku || '').trim();
      const sourceBarcode = String(item.barcode || '').trim();
      const existing = grouped.get(key);
      if (existing) {
        existing.quantity += quantity;
        existing.scanQuantity += scanQuantity;
        existing.skipQuantity = Number(existing.skipQuantity || 0) + skipQuantity;
        existing.skipScan = Number(existing.skipQuantity || 0) >= existing.scanQuantity;
        if (sourceSku && !existing.sourceSkus.includes(sourceSku)) existing.sourceSkus.push(sourceSku);
        if (sourceBarcode && !existing.sourceBarcodes.includes(sourceBarcode)) existing.sourceBarcodes.push(sourceBarcode);
        return;
      }

      grouped.set(key, {
        ...item,
        quantity,
        scanQuantity,
        skipQuantity,
        sourceSkus: sourceSku ? [sourceSku] : [],
        sourceBarcodes: sourceBarcode ? [sourceBarcode] : []
      });
    });

    return Array.from(grouped.values());
  };

  const scanItems = () => order ? consolidateScanItems(order.items) : [];
  const totalRequired = () => scanItems().reduce((sum, item) => sum + scanQuantityFor(item), 0);
  const totalScanned = () => scanItems().reduce((sum, item) => {
    const required = scanQuantityFor(item);
    return sum + skipQuantityFor(item) + Math.min(scanCountFor(scanSkuFor(item)), manualQuantityFor(item), required);
  }, 0);

  const currentProgress = () => ({
    completed: totalScanned(),
    required: totalRequired()
  });

  const clearPendingScanQueue = () => {
    if (!order) return;
    const queues = readPendingScanQueues();
    delete queues[scanQueueKey()];
    writePendingScanQueues(queues);
  };

  const persistPendingScanQueue = () => {
    if (!order) return;
    const hasPendingCompletion = scanCompletionQueued && !scanCompletedOnServer;
    if (!pendingScanEvents.length && !hasPendingCompletion) {
      clearPendingScanQueue();
      return;
    }

    const queues = readPendingScanQueues();
    queues[scanQueueKey()] = {
      order_id: String(order.id || orderId || ''),
      source_platform: normalizeSourceKey(order.platform || ''),
      source_account: sourceKeyFromOrder(order),
      events: activeFlushBatch.concat(pendingScanEvents),
      progress: currentProgress(),
      complete: hasPendingCompletion,
      updated_at: new Date().toISOString()
    };
    writePendingScanQueues(queues);
  };

  const restorePendingScanQueue = () => {
    if (!order) return;
    const queue = readPendingScanQueues()[scanQueueKey()];
    if (!queue || typeof queue !== 'object') return;
    pendingScanEvents = Array.isArray(queue.events) ? queue.events.filter((event) => event && typeof event === 'object') : [];
    scanCompletionQueued = Boolean(queue.complete);
    pendingScanEvents.forEach((event) => {
      if (event.type !== 'scan') return;
      const sku = String(event.sku || '').trim();
      if (!sku) return;
      scans.set(sku, scanCountFor(sku) + Math.max(1, Number(event.quantity || 1)));
    });
  };

  const scheduleScanFlush = (delay = scanFlushDelayMs) => {
    if (flushTimer) return;
    flushTimer = window.setTimeout(() => {
      flushTimer = 0;
      flushScanEvents().catch(() => {});
    }, delay);
  };

  const updateSyncStatus = (stateName = '') => {
    if (!syncStatus) return;
    const pending = pendingScanEvents.length + (scanCompletionQueued && !scanCompletedOnServer ? 1 : 0);
    syncStatus.hidden = stateName === '' && pending === 0 && !flushingScans;
    syncStatus.classList.toggle('is-error', stateName === 'error');
    syncStatus.textContent = stateName === 'error'
      ? `Sync pending (${pending || 'retry'})`
      : (flushingScans ? 'Syncing scans' : `Sync pending (${pending})`);
  };

  const queueScanEvent = (event) => {
    pendingScanEvents.push({
      ...event,
      client_created_at: new Date().toISOString(),
      progress_scanned: totalScanned(),
      progress_required: totalRequired()
    });
    persistPendingScanQueue();
    updateSyncStatus();
    scheduleScanFlush();
  };

  const ensureClaimOnServer = async () => {
    if (!order || claimSynced) return true;
    if (claimSyncPromise) return claimSyncPromise;
    claimSyncPromise = postOrderAction('claim_order')
      .then(() => {
        claimSynced = true;
        return true;
      })
      .finally(() => {
        claimSyncPromise = null;
      });
    return claimSyncPromise;
  };

  const flushScanEvents = async () => {
    const hasPendingCompletion = scanCompletionQueued && !scanCompletedOnServer;
    if (!order || flushingScans || (pendingScanEvents.length === 0 && !hasPendingCompletion)) {
      updateSyncStatus();
      return pendingScanEvents.length === 0 && !hasPendingCompletion;
    }

    flushingScans = true;
    updateSyncStatus();
    const batch = pendingScanEvents.splice(0, pendingScanEvents.length);
    activeFlushBatch = batch;
    persistPendingScanQueue();
    try {
      await ensureClaimOnServer();
      if (batch.length) {
        await postOrderAction('record_scan', {
          events: batch,
          progress: currentProgress()
        });
      }
      if (scanCompletionQueued && !scanCompletedOnServer) {
        await postOrderAction('complete_scan', { progress: currentProgress() });
        scanCompletedOnServer = true;
      }
      activeFlushBatch = [];
      flushingScans = false;
      persistPendingScanQueue();
      updateSyncStatus();
      return pendingScanEvents.length === 0 && (!scanCompletionQueued || scanCompletedOnServer);
    } catch (error) {
      pendingScanEvents = activeFlushBatch.concat(pendingScanEvents);
      activeFlushBatch = [];
      flushingScans = false;
      persistPendingScanQueue();
      updateSyncStatus('error');
      scheduleScanFlush();
      setError(error instanceof Error ? error.message : 'Scan sync failed. Final fulfillment is blocked until sync completes.');
      return false;
    }
  };

  const maybeOpenPrintLabelPage = () => {
    if (!order || printRedirecting) return;
    if (stockWarningRequiresDismissal()) return;
    if (totalRequired() <= 0 || totalScanned() < totalRequired()) return;
    scanCompletionQueued = true;
    persistPendingScanQueue();
    updateSyncStatus();
    scheduleScanFlush();
    openPrintLabelPage();
  };

  const normalizeScanCode = (value) => String(value || '').trim().toUpperCase();
  const skuFromBarcode = (value) => {
    const barcode = normalizeScanCode(value);
    const sku = barcode.slice(0, -1);
    return /^\d{11}$/.test(sku) ? `0${sku}` : sku;
  };

  const setError = (message) => {
    if (!scanError) return;
    scanError.textContent = message;
    scanError.hidden = message === '';
    // Two identical shake animations, alternated, so each new error shakes again.
    if (message) scanError.classList.toggle('is-again');
  };

  let scanStatusState = { title: '', detail: '', tone: 'info', seq: 0 };
  let pushMobileSummary = () => {};
  const setScanStatus = (title, detail = '', tone = 'info') => {
    scanStatusState = { title, detail, tone, seq: scanStatusState.seq + 1 };
    pushMobileSummary();
    if (!scanStatus) return;
    scanStatus.classList.toggle('is-ok', tone === 'ok');
    scanStatus.classList.toggle('is-error', tone === 'error');
    scanStatus.innerHTML = `
      <strong>${escapeHtml(title)}</strong>
      <span>${escapeHtml(detail)}</span>
    `;
  };

  const openPrintLabelPage = () => {
    if (!order || printRedirecting) return;
    printRedirecting = true;
    try {
      window.sessionStorage.setItem(activeOrderStorageKey, order.id);
    } catch (_error) {
      // Query string still carries the order id.
    }
    setScanStatus('Scan complete', 'Opening label choices while sync continues in the background.', 'ok');
    pollMobileScanner();
    const account = String(order.sourceAccountKey || order.account_key || '');
    const platform = String(order.platform || '').toLowerCase();
    const labelPageUrl = `../print-label/?order=${encodeURIComponent(order.id)}${account ? `&account=${encodeURIComponent(account)}` : ''}${platform ? `&platform=${encodeURIComponent(platform)}` : ''}${params.get('handoff') ? `&handoff=${encodeURIComponent(params.get('handoff'))}` : ''}`;
    if (scanCompleteLink) scanCompleteLink.href = labelPageUrl;
    if (scanComplete) scanComplete.hidden = false;
    window.setTimeout(() => {
      window.location.href = labelPageUrl;
    }, 420);
  };

  const expectedScanCodes = () => {
    if (!order) return '';
    return [...new Set(scanItems().map((item) => scanSkuFor(item)).filter(Boolean))].join(', ');
  };

  const sourceLabels = {
    'jenang-gemi-shopee': 'JG Shopee',
    'zero-shopee': 'ZERO Shopee',
    'zfit-shopee': 'ZFIT Shopee',
    'jenang-gemi-tiktok': 'JG TikTok',
    'zero-tiktok': 'ZERO TikTok',
    'zfit-tiktok': 'ZFIT TikTok'
  };
  // The order's shop and size under its ID, e.g. "JG Shopee · 2 products · 3 units".
  const renderOrderMeta = () => {
    if (!orderMetaNode) return;
    if (!order) {
      orderMetaNode.innerHTML = '';
      return;
    }
    const platform = normalizeSourceKey(order.platform || '');
    const account = String(order.account || '').trim();
    const source = platform === 'whatsapp' ? 'Whatsapp'
      : (platform === 'partner' ? String(order.partnerName || order.partner_name || account || 'Partner')
        : (sourceLabels[sourceKeyFromOrder(order)] || account || String(order.platform || '')));
    const items = Array.isArray(order.items) ? order.items : [];
    const units = items.reduce((sum, item) => sum + Math.max(0, Number(item.quantity || 0)), 0);
    orderMetaNode.innerHTML = [
      source ? `<span data-no-i18n>${escapeHtml(source)}</span>` : '',
      `<span>${items.length} ${items.length === 1 ? 'product' : 'products'}</span>`,
      `<span>${units} ${units === 1 ? 'unit' : 'units'}</span>`
    ].join('');
  };

  // Big count over a small total; the node's text stays "scanned/required".
  const renderProgress = (scanned, required) => {
    if (scanProgress) {
      scanProgress.textContent = `${scanned}/${required}`;
      scanProgress.innerHTML = `<b>${scanned}</b><small>/${required}</small>`;
    }
    if (scanBar && scanBar.style) {
      scanBar.style.width = `${required > 0 ? Math.min(100, (scanned / required) * 100) : 0}%`;
      scanBar.classList.toggle('is-complete', required > 0 && scanned >= required);
    }
  };

  const render = () => {
    renderStockWarning();
    renderOrderMeta();
    if (!order) {
      if (scanList) scanList.innerHTML = '<div class="admin-board-empty">Return to the order board and start an order first.</div>';
      renderProgress(0, 0);
      return;
    }

    const scanned = totalScanned();
    const required = totalRequired();
    renderProgress(scanned, required);
    if (scanList) {
      const rows = scanItems().map((item) => {
        const scanSku = scanSkuFor(item);
        const required = scanQuantityFor(item);
        const skipped = skipQuantityFor(item);
        const manualRequired = manualQuantityFor(item);
        const sourceSkus = sourceSkusFor(item).filter((sku) => sku && sku !== scanSku);
        return {
          key: scanSku,
          name: String(item.scanProductName || item.productName || scanSku),
          code: sourceSkus.length === 1 ? `Order ${sourceSkus[0]} → scan ${scanSku}` : `${scanSku} / ${item.scanBarcode || item.barcode}`,
          scanned: skipped + Math.min(scanCountFor(scanSku), manualRequired, required),
          required,
          skipped: skipped > 0,
          soldOut: Boolean(soldOutByScanSku.get(scanSku))
        };
      });
      const flashKey = Date.now() - lastAcceptedAt < 800 ? lastAcceptedSku : '';
      if (window.JGScanChecklist?.mount) {
        // Updates the rows in place so each scan animates its ring, tick and strike.
        window.JGScanChecklist.mount(scanList, rows, { flashKey, flashId: lastAcceptedAt });
      } else {
        scanList.innerHTML = window.JGScanChecklist
          ? window.JGScanChecklist.render(rows, { flashKey })
          : rows.map((row) => `<p>${escapeHtml(row.name)} · ${escapeHtml(row.code)} ${row.scanned}/${row.required}</p>`).join('');
      }
    }

    if (required > 0 && scanned >= required) {
      window.setTimeout(maybeOpenPrintLabelPage, 120);
    }
  };

  const handleScan = (value, options = {}) => {
    if (!order || !value) return false;
    const scannedCode = skuFromBarcode(value);
    if (!scannedCode) return false;
    if (stockWarningRequiresDismissal()) {
      const message = 'Sold-out product detected. Dismiss the stock warning before scanning.';
      setError(message);
      setScanStatus('SCAN BLOCKED — SOLD OUT', 'Update PO amount received, or dismiss the warning to continue.', 'error');
      if (stockWarningDismiss instanceof HTMLButtonElement) stockWarningDismiss.focus();
      return false;
    }
    const now = Date.now();
    // Phone scans are already one-per-item; only debounce USB/keyboard input.
    if (!options.fromPhone && lastScanKey === scannedCode && now - lastScanAt < 450) return false;
    lastScanKey = scannedCode;
    lastScanAt = now;
    setScanStatus(`Received ${scannedCode}`, 'Checking this scan against the active order.');
    const items = scanItems();
    const match = items.find((item) => {
      const itemSku = normalizeScanCode(scanSkuFor(item));
      const itemBarcode = normalizeScanCode(item.scanBarcode || item.barcode);
      return scannedCode === itemSku || scannedCode === itemBarcode;
    });

    if (!match) {
      const soldSkuMatch = items.find((item) => {
        const sourceSkus = sourceSkusFor(item).map(normalizeScanCode);
        const sourceBarcodes = sourceBarcodesFor(item).map(normalizeScanCode);
        const scanSku = normalizeScanCode(scanSkuFor(item));
        return (sourceSkus.includes(scannedCode) || sourceBarcodes.includes(scannedCode)) && scannedCode !== scanSku;
      });

      if (soldSkuMatch) {
        const requiredSku = scanSkuFor(soldSkuMatch);
        const requiredCount = scanQuantityFor(soldSkuMatch);
        const message = `ASTRA requires ${requiredCount} scan${requiredCount === 1 ? '' : 's'} of ${requiredSku} for this order SKU.`;
        setError(message);
        setScanStatus('Scan is the order SKU', message, 'error');
        queueScanEvent({
          type: 'scan_error',
          code: scannedCode,
          sku: requiredSku,
          message
        });
        return false;
      }

      setError('Barcode not found in this order.');
      setScanStatus('Scan not found', `${scannedCode} is not required. Expected: ${expectedScanCodes() || 'No active SKU'}.`, 'error');
      queueScanEvent({
        type: 'scan_error',
        code: scannedCode,
        message: 'Barcode not found in this order.'
      });
      return false;
    }

    const matchManualRequired = manualQuantityFor(match);
    if (matchManualRequired <= 0) {
      setError(`${match.scanProductName || match.productName} is set to Skip Scan.`);
      setScanStatus('Scan skipped', `${match.scanProductName || match.productName} is already counted as scanned.`, 'error');
      queueScanEvent({
        type: 'scan_error',
        code: scannedCode,
        sku: scanSkuFor(match),
        message: 'Scanned item is configured as Skip Scan.'
      });
      return false;
    }

    const matchSku = scanSkuFor(match);
    const current = scanCountFor(matchSku);
    if (current >= matchManualRequired) {
      setError(`${match.scanProductName || match.productName} is already fully scanned.`);
      setScanStatus('Already complete', `${match.scanProductName || match.productName} does not need more scans.`, 'error');
      queueScanEvent({
        type: 'scan_error',
        code: scannedCode,
        sku: scanSkuFor(match),
        message: 'Item already fully scanned.'
      });
      return false;
    }

    scans.set(matchSku, current + 1);
    lastAcceptedSku = matchSku;
    lastAcceptedAt = Date.now();
    setError('');
    queueScanEvent({
      type: 'scan',
      code: scannedCode,
      sku: matchSku,
      quantity: 1,
      message: `${match.scanProductName || match.productName} accepted`
    });
    render();
    setScanStatus('Scan accepted', `${match.scanProductName || match.productName} ${skipQuantityFor(match) + current + 1}/${scanQuantityFor(match)}`, 'ok');
    if (totalRequired() > 0 && totalScanned() >= totalRequired()) {
      maybeOpenPrintLabelPage();
    }
    return true;
  };

  const submitScanBuffer = () => {
    const value = scanBuffer;
    scanBuffer = '';
    window.clearTimeout(scanBufferTimer);
    handleScan(value);
  };

  const pushSerialChunk = (chunk) => {
    serialReadBuffer += chunk;
    const parts = serialReadBuffer.split(/\r\n|\r|\n|\t/);
    serialReadBuffer = parts.pop() || '';
    parts.forEach((part) => handleScan(part));
    window.clearTimeout(scanBufferTimer);
    scanBufferTimer = window.setTimeout(() => {
      if (!serialReadBuffer.trim()) return;
      const value = serialReadBuffer;
      serialReadBuffer = '';
      handleScan(value);
    }, 160);
  };

  const readSerialLoop = async () => {
    if (!serialPort?.readable) return;
    const decoder = new TextDecoderStream();
    const closed = serialPort.readable.pipeTo(decoder.writable);
    serialReader = decoder.readable.getReader();
    try {
      while (true) {
        const { value, done } = await serialReader.read();
        if (done) break;
        if (value) pushSerialChunk(value);
      }
    } catch (_error) {
      setScanStatus('Barcode input unavailable', 'Scanner setup and testing are available in Store Ops Settings.');
    } finally {
      serialReader?.releaseLock();
      serialReader = null;
      await closed.catch(() => {});
    }
  };

  const openSerialPort = async (port) => {
    serialPort = port;
    window.clearInterval(serverSerialTimer);
    serverSerialTimer = 0;
    if (!serialPort.readable && !serialPort.writable) {
      await serialPort.open({ baudRate: Number(scannerSettings.baud_rate || 9600) });
    }
    setScanStatus('Ready to scan', 'Scan each product barcode.');
    readSerialLoop().catch(() => {});
  };

  const openApprovedSerialScanner = async () => {
    if (!navigator.serial || serialPort?.readable || serialPort?.writable) return false;
    const ports = await navigator.serial.getPorts();
    if (!ports.length) return false;
    await openSerialPort(ports[0]);
    return true;
  };

  const pollServerSerialScanner = async () => {
    if (serialPort?.readable || serialPort?.writable) return;
    if (!serverCanSeeLocalUsb()) {
      window.clearInterval(serverSerialTimer);
      serverSerialTimer = 0;
      if (!serverSerialErrorShown) {
        serverSerialErrorShown = true;
        setScanStatus('Ready for barcode input', 'Scanner setup and testing are available in Store Ops Settings.');
      }
      return;
    }
    try {
      const query = new URLSearchParams({ baud_rate: String(scannerSettings.baud_rate || 9600) });
      const response = await fetch(`${scanSerialEndpoint}?${query.toString()}`, {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      });
      const payload = await readJsonResponse(response, 'Unable to read server USB-COM scanner.');
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || 'Unable to read server USB-COM scanner.');
      }
      serverSerialErrorShown = false;
      const codes = Array.isArray(payload.codes) ? payload.codes : [];
      codes.forEach((code) => handleScan(code));
      if (codes.length) setScanStatus('Ready to scan', `Reading ${payload.device || 'serial device'}.`);
    } catch (error) {
      if (serverSerialErrorShown) return;
      serverSerialErrorShown = true;
      const message = error instanceof Error ? error.message : 'Unable to read server USB-COM scanner.';
      setScanStatus('USB-COM scanner not readable', `${message} Web Serial is still available from Chrome or Edge.`);
    }
  };

  const startServerSerialPolling = () => {
    if (serverSerialTimer) return;
    pollServerSerialScanner();
    serverSerialTimer = window.setInterval(pollServerSerialScanner, 280);
  };

  const bindBrowserSerialEvents = () => {
    if (!navigator.serial || typeof navigator.serial.addEventListener !== 'function') return;
    navigator.serial.addEventListener('connect', () => {
      openApprovedSerialScanner().catch(() => {
        setScanStatus('Ready for barcode input', 'Scanner setup and testing are available in Store Ops Settings.');
      });
    });
    navigator.serial.addEventListener('disconnect', (event) => {
      if (event.target && event.target !== serialPort) return;
      if (serialReader) serialReader.cancel().catch(() => {});
      serialPort = null;
      setScanStatus('Barcode input unavailable', 'Scanner setup and testing are available in Store Ops Settings.');
    });
  };

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target === stockWarningDismiss && (event.key === 'Enter' || event.key === ' ')) return;

    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      submitScanBuffer();
      return;
    }

    if (event.key.length !== 1) return;
    event.preventDefault();
    scanBuffer += event.key;
    window.clearTimeout(scanBufferTimer);
    scanBufferTimer = window.setTimeout(submitScanBuffer, 260);
  });

  stockWarningDismiss?.addEventListener('click', () => {
    if (!soldOutSignature) return;
    dismissedSoldOutSignature = soldOutSignature;
    setError('');
    render();
    setScanStatus('Stock warning dismissed', 'Scanning is enabled. Confirm the PO amount received before printing.', 'ok');
    if (totalRequired() > 0 && totalScanned() >= totalRequired()) {
      window.setTimeout(maybeOpenPrintLabelPage, 120);
    }
  });

  let stockResumeTimer = 0;
  const refreshStockOnResume = () => {
    window.clearTimeout(stockResumeTimer);
    stockResumeTimer = window.setTimeout(() => {
      refreshStockInBackground();
    }, 40);
  };

  window.addEventListener('focus', refreshStockOnResume);
  window.addEventListener('pageshow', refreshStockOnResume);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshStockOnResume();
  });

  // Mobile scanner relay: a phone signed in to the same profile can scan for
  // this page. Its barcodes go through handleScan exactly like USB scans.
  let mobileSession = '';
  let mobileAfterId = 0;
  let mobileTimer = 0;
  let mobilePolling = false;
  let mobilePhoneConnected = false;
  let mobileSentSummary = '';

  const mobileSummary = () => ({
    scanned: totalScanned(),
    required: totalRequired(),
    items: scanItems().map((item) => {
      const required = scanQuantityFor(item);
      return {
        name: String(item.scanProductName || item.productName || scanSkuFor(item)),
        code: scanSkuFor(item),
        scanned: skipQuantityFor(item) + Math.min(scanCountFor(scanSkuFor(item)), manualQuantityFor(item), required),
        required
      };
    }),
    status: scanStatusState
  });

  let mobileScannerError = '';
  const renderMobileScannerStatus = () => {
    if (!mobileScannerStatus || !mobileScannerRow) return;
    const waiting = !mobileScannerError && !mobilePhoneConnected;
    mobileScannerStatus.classList.toggle('is-error', Boolean(mobileScannerError));
    mobileScannerStatus.classList.toggle('is-waiting', waiting);
    mobileScannerStatus.textContent = mobileScannerError
      ? `Phone scanner unavailable: ${mobileScannerError}`
      : (mobilePhoneConnected ? 'Phone scanner connected' : 'Phone scanner on · waiting for the phone');
    mobileScannerRow.hidden = !mobileScannerError && !mobileSession;
  };

  const postMobileScanner = (body, keepalive = false) => fetch(mobileScannerEndpoint, {
    method: 'POST',
    cache: 'no-store',
    credentials: 'same-origin',
    keepalive,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body)
  }).then((response) => response.json().then((payload) => {
    if (!response.ok || payload.ok === false) throw new Error(payload.error || 'Mobile scanner unavailable.');
    return payload;
  }));

  // While a phone is connected the server holds each poll open until a scan
  // arrives (up to 10 s), so phone scans land immediately. Without a phone,
  // check every 3 s for one to connect.
  const scheduleMobilePoll = () => {
    window.clearTimeout(mobileTimer);
    if (!mobileSession || printRedirecting) return;
    mobileTimer = window.setTimeout(pollMobileScanner, mobilePhoneConnected ? 0 : 3000);
  };

  // Send each new result to the phone right away instead of on the next poll.
  let mobileUpdateTimer = 0;
  pushMobileSummary = () => {
    if (!mobileSession) return;
    window.clearTimeout(mobileUpdateTimer);
    mobileUpdateTimer = window.setTimeout(() => {
      if (!mobileSession) return;
      const summary = JSON.stringify(mobileSummary());
      if (summary === mobileSentSummary) return;
      mobileSentSummary = summary;
      postMobileScanner({ action: 'update', session: mobileSession, summary: JSON.parse(summary) }, printRedirecting)
        .catch(() => { mobileSentSummary = ''; });
    }, 30);
  };

  async function pollMobileScanner() {
    if (!mobileSession || mobilePolling) return;
    mobilePolling = true;
    let receivedCodes = false;
    let pollFailed = false;
    try {
      const summary = JSON.stringify(mobileSummary());
      const payload = await postMobileScanner({
        action: 'poll',
        session: mobileSession,
        after: mobileAfterId,
        wait: mobilePhoneConnected ? 10 : 0,
        summary: summary === mobileSentSummary ? null : JSON.parse(summary)
      });
      mobileSentSummary = summary;
      mobilePhoneConnected = Boolean(payload.phone_connected);
      if (!payload.active) {
        // A newer scan page for this profile took over the phone.
        mobileSession = '';
      } else {
        (payload.codes || []).forEach((event) => {
          mobileAfterId = Math.max(mobileAfterId, Number(event.id || 0));
          receivedCodes = true;
          if (!printRedirecting) handleScan(String(event.code || ''), { fromPhone: true });
        });
      }
    } catch (_error) {
      // Keep the USB scanner working; retry the phone relay shortly.
      pollFailed = true;
    } finally {
      mobilePolling = false;
      renderMobileScannerStatus();
      if (pollFailed && mobileSession) {
        window.clearTimeout(mobileTimer);
        mobileTimer = window.setTimeout(pollMobileScanner, 2000);
      } else if (receivedCodes && mobileSession) {
        window.setTimeout(pollMobileScanner, 0);
      } else {
        scheduleMobilePoll();
      }
    }
  }

  const startMobileScanner = async () => {
    if (!order || !phoneModeOn() || isPhoneDevice) return;
    try {
      const summary = mobileSummary();
      const payload = await postMobileScanner({ action: 'start', order_id: String(order.id || orderId || ''), summary });
      mobileSession = String(payload.session || '');
      mobileScannerError = '';
      mobileSentSummary = JSON.stringify(summary);
      mobilePhoneConnected = Boolean(payload.phone_connected);
      renderMobileScannerStatus();
      scheduleMobilePoll();
    } catch (error) {
      mobileSession = '';
      mobileScannerError = error instanceof Error ? error.message : 'Unable to reach the phone relay.';
      renderMobileScannerStatus();
    }
  };

  const endMobileScanner = () => {
    window.clearTimeout(mobileTimer);
    if (!mobileSession) return;
    const session = mobileSession;
    mobileSession = '';
    postMobileScanner({ action: 'end', session }, true).catch(() => {});
  };

  mobileScannerUseUsb?.addEventListener('click', () => {
    try { window.localStorage.setItem(scannerModeKey, 'usb'); } catch (_error) { /* Session still ends below. */ }
    endMobileScanner();
    mobileScannerError = '';
    mobilePhoneConnected = false;
    renderMobileScannerStatus();
    setScanStatus('Ready to scan', 'Using the USB scanner. Turn the phone back on in Settings.');
  });

  const startPhoneCamera = () => {
    const box = document.querySelector('[data-phone-camera]');
    const video = document.querySelector('[data-phone-camera-video]');
    const msg = document.querySelector('[data-phone-camera-msg]');
    const text = document.querySelector('[data-phone-camera-text]');
    const retry = document.querySelector('[data-phone-camera-retry]');
    if (!order || !box || !video || !window.JGCameraScanner) return;
    box.hidden = false;
    document.body.classList.add('is-phone-scan');
    const camera = window.JGCameraScanner.create({
      video,
      onCode: (code) => {
        box.classList.add('is-hit');
        window.setTimeout(() => box.classList.remove('is-hit'), 250);
        if (!handleScan(code, { fromPhone: true })) {
          window.JGCameraScanner.beep([330, 220], 0.32);
          window.JGCameraScanner.vibrate([200, 80, 200, 80, 200]);
        }
      },
      onState: (state, message) => {
        if (state === 'opening') { text.textContent = 'Opening camera…'; retry.hidden = true; msg.hidden = false; }
        else if (state === 'on') msg.hidden = true;
        else if (state === 'error') { text.textContent = message || 'Unable to open the camera.'; retry.hidden = false; msg.hidden = false; }
      }
    });
    retry?.addEventListener('click', () => camera.start());
    camera.start();
    document.addEventListener('visibilitychange', () => {
      if (printRedirecting) return;
      if (document.visibilityState === 'visible') camera.start();
      else camera.stop();
    });
    window.addEventListener('pagehide', () => camera.stop());
  };

  const initialize = async () => {
    applyStockRows(readCachedStockRows());
    refreshStockInBackground();
    try {
      const response = await fetch(scanBridgeEndpoint, {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      });
      const payload = await readJsonResponse(response, 'Unable to load scanner settings.');
      scannerSettings = payload.settings || scannerSettings;
    } catch (_error) {
      scannerSettings = { baud_rate: 9600 };
    }

    restorePendingScanQueue();
    render();
    updateSyncStatus();
    startMobileScanner();
    if (isPhoneDevice) {
      startPhoneCamera();
      setScanStatus('Ready to scan', 'Point the camera at each product barcode.');
      if (pendingScanEvents.length || (scanCompletionQueued && !scanCompletedOnServer)) scheduleScanFlush();
      return;
    }
    if (pendingScanEvents.length || (scanCompletionQueued && !scanCompletedOnServer)) {
      scheduleScanFlush();
    }
    if (!navigator.serial) {
      setScanStatus('Checking USB-COM scanner', 'Reading the local serial device if the server can access it.');
      startServerSerialPolling();
      return;
    }

    try {
      if (!(await openApprovedSerialScanner())) {
        setScanStatus('Ready for barcode input', 'Scanner setup and testing are available in Store Ops Settings.');
        if (serverCanSeeLocalUsb()) startServerSerialPolling();
      }
    } catch (_error) {
      setScanStatus('Ready for barcode input', 'Scanner setup and testing are available in Store Ops Settings.');
      if (serverCanSeeLocalUsb()) startServerSerialPolling();
    }
  };

  window.addEventListener('pagehide', () => {
    window.clearTimeout(stockResumeTimer);
    window.clearTimeout(flushTimer);
    flushTimer = 0;
    persistPendingScanQueue();
    window.clearInterval(serverSerialTimer);
    endMobileScanner();
    if (serialReader) serialReader.cancel().catch(() => {});
    if (serialPort?.readable || serialPort?.writable) serialPort.close().catch(() => {});
  });

  bindBrowserSerialEvents();
  initialize();
});
