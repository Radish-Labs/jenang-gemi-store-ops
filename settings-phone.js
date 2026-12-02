// On a phone, Settings is a page of its own (opened from the dock): Theme and
// Language on one screen, Platform colors as a sub-page with Save. The USB
// scanner and the print helper are set up on the packing computer.
document.addEventListener('DOMContentLoaded', () => {
  if (document.documentElement.dataset.device !== 'phone') return;
  const modal = document.querySelector('[data-store-settings-modal]');
  const panels = modal?.querySelector('.admin-settings-panels');
  if (!modal || !panels) return;

  // Pages whose Settings only has computer tabs: nothing to set on a phone.
  const phoneTabs = modal.querySelectorAll('[data-settings-tab]:not([data-settings-tab="scanner"]):not([data-settings-tab="printer"])');
  if (!phoneTabs.length) {
    document.querySelectorAll('[data-open-store-settings]').forEach((button) => { button.hidden = true; });
    document.querySelectorAll('[data-phone-dock-settings]').forEach((button) => { button.hidden = true; });
    return;
  }
  const t = (text) => (window.StoreOpsI18n?.t ? window.StoreOpsI18n.t(text) : text);
  const tab = (key) => modal.querySelector(`[data-settings-tab="${key}"]`);
  const mainTab = Array.from(phoneTabs).find((button) => button.dataset.settingsTab !== 'platforms');

  // Section headings on the one-screen page.
  [['theme', 'Theme'], ['language', 'Language']].forEach(([key, label]) => {
    const panel = modal.querySelector(`[data-settings-panel="${key}"]`);
    if (!panel) return;
    const heading = document.createElement('h2');
    heading.className = 'admin-settings-phone-heading';
    heading.textContent = t(label);
    panel.prepend(heading);
  });

  const note = document.createElement('p');
  note.className = 'admin-settings-phone-note';
  note.textContent = t('Scanner and label printer: set up on the packing computer.');
  panels.appendChild(note);

  // Platform colors: a row on the main page that opens the sub-page.
  const platformsTab = tab('platforms');
  const platformsPanel = modal.querySelector('[data-settings-panel="platforms"]');
  let preview = null;
  if (platformsTab && platformsPanel) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'admin-settings-phone-row';
    row.innerHTML = '<span class="admin-settings-phone-row-icon" aria-hidden="true"></span><strong></strong><span class="admin-settings-phone-dots" aria-hidden="true"></span><span class="admin-settings-phone-chevron" aria-hidden="true"></span>';
    row.querySelector('strong').textContent = t('Platform colors');
    preview = row.querySelector('.admin-settings-phone-dots');
    row.addEventListener('click', () => platformsTab.click());
    panels.insertBefore(row, note);

    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'admin-settings-phone-back';
    back.setAttribute('aria-label', t('Back to Settings'));
    back.title = t('Back to Settings');
    back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
    back.addEventListener('click', () => mainTab?.click());
    modal.querySelector('.admin-settings-header')?.prepend(back);

    // Save errors show on the sub-page, under its description.
    const error = modal.querySelector('[data-store-settings-error]');
    const head = platformsPanel.querySelector('.admin-settings-section-head');
    if (error && head) head.after(error);

    // The row shows the colours already picked.
    const list = platformsPanel.querySelector('[data-source-color-list]');
    const paintPreview = () => {
      const colours = [];
      list?.querySelectorAll('.admin-source-color-btn.is-active, .admin-source-color-custom.is-active').forEach((swatch) => {
        const value = getComputedStyle(swatch).getPropertyValue('--source-swatch').trim();
        if (value && value !== 'transparent' && !colours.includes(value)) colours.push(value);
      });
      preview.replaceChildren(...colours.slice(0, 3).map((colour) => {
        const dot = document.createElement('i');
        dot.style.background = colour;
        return dot;
      }));
    };
    if (list) new MutationObserver(paintPreview).observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    paintPreview();
  }

  // The sub-page is open while the Platforms tab is the active one.
  const syncSubPage = () => {
    const active = modal.querySelector('[data-settings-tab].is-active');
    modal.classList.toggle('is-phone-sub', active?.dataset.settingsTab === 'platforms');
  };
  new MutationObserver(syncSubPage).observe(modal.querySelector('.admin-settings-nav') || modal, { subtree: true, attributes: true, attributeFilter: ['class'] });

  // Opening Settings always starts on the main page.
  const computerOnly = ['scanner', 'printer'];
  const showPhoneTab = () => {
    if (modal.hidden) return;
    const active = modal.querySelector('[data-settings-tab].is-active');
    if (!active || computerOnly.includes(active.dataset.settingsTab) || active.dataset.settingsTab === 'platforms') {
      mainTab?.click();
    }
    syncSubPage();
  };
  new MutationObserver(showPhoneTab).observe(modal, { attributes: true, attributeFilter: ['hidden'] });
  syncSubPage();
});
