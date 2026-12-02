// Store Ops 2.0 shell controls, on every page with the sidebar (the Orders
// page and the shared shell):
// - the top-bar button that flips between the dark and light theme,
// - Settings > Language (English or Bahasa Indonesia, via redesign/i18n.js),
// - the gliding highlights in the sidebar and in the Settings tab rail,
// - on the Orders top bar, the "N listed" count next to the title and the
//   red "<1h" number while any order is under an hour.
document.addEventListener('DOMContentLoaded', () => {
  const html = document.documentElement;
  const onComputer = html.dataset.device !== 'phone';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Theme switch in the top bar. On the Orders page the Settings > Theme
  // buttons own the choice, so the switch presses the matching one.
  const themeButtons = Array.from(document.querySelectorAll('[data-store-theme-toggle]'));
  const currentTheme = () => (html.dataset.adminTheme === 'light' ? 'light' : 'dark');
  const labelThemeButtons = () => {
    const label = currentTheme() === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
    const text = window.StoreOpsI18n?.t ? window.StoreOpsI18n.t(label) : label;
    themeButtons.forEach((button) => {
      button.setAttribute('aria-label', text);
      button.title = text;
    });
  };
  const setTheme = (theme) => {
    const option = document.querySelector(`[data-theme-option="${theme}"]`);
    if (option instanceof HTMLButtonElement) {
      option.click();
    } else {
      html.dataset.adminThemePreference = theme;
      html.dataset.adminTheme = theme;
      try { window.localStorage.setItem('jg-admin-theme', theme); } catch (_error) { /* Still switches for this page. */ }
    }
  };
  themeButtons.forEach((button) => button.addEventListener('click', () => {
    const next = currentTheme() === 'light' ? 'dark' : 'light';
    if (document.startViewTransition && !reduceMotion) document.startViewTransition(() => setTheme(next));
    else setTheme(next);
  }));
  if (themeButtons.length) {
    labelThemeButtons();
    new MutationObserver(labelThemeButtons).observe(html, { attributes: true, attributeFilter: ['data-admin-theme'] });
    // Another tab changed the theme: shared pages follow it too.
    window.addEventListener('storage', (event) => {
      if (event.key !== 'jg-admin-theme' || document.querySelector('[data-theme-option]')) return;
      const theme = event.newValue === 'light' ? 'light' : (event.newValue === 'system'
        ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
        : 'dark');
      html.dataset.adminThemePreference = event.newValue || 'dark';
      html.dataset.adminTheme = theme;
    });
  }

  // Settings > Language: mark the current language; choosing the other one
  // saves it and reloads the page in that language.
  const language = window.StoreOpsI18n?.lang || html.dataset.lang || 'en';
  document.querySelectorAll('[data-language-option]').forEach((button) => {
    const isCurrent = button.dataset.languageOption === language;
    button.classList.toggle('is-active', isCurrent);
    button.setAttribute('aria-pressed', String(isCurrent));
    button.addEventListener('click', () => {
      if (button.dataset.languageOption !== language) window.StoreOpsI18n?.set(button.dataset.languageOption);
    });
  });

  // The Language tab: the page scripts only switch the tabs they know, so this
  // one is shown here (same classes, hidden flags and title as the others).
  document.addEventListener('click', (event) => {
    const tab = event.target instanceof Element ? event.target.closest('[data-settings-tab="language"]') : null;
    if (!tab) return;
    event.stopPropagation();
    const modal = tab.closest('[data-store-settings-modal]') || document;
    modal.querySelectorAll('[data-settings-tab]').forEach((button) => {
      const isActive = button === tab;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-selected', String(isActive));
    });
    modal.querySelectorAll('[data-settings-panel]').forEach((panel) => {
      const isActive = panel.dataset.settingsPanel === 'language';
      panel.classList.toggle('is-active', isActive);
      panel.hidden = !isActive;
    });
    const title = modal.querySelector('[data-settings-title]');
    if (title) title.textContent = window.StoreOpsI18n?.t ? window.StoreOpsI18n.t('Language') : 'Language';
  }, true);

  // The Settings subtitle follows the open tab (Scanner keeps the page's own line).
  const settingsLines = {
    theme: 'Choose how Store Ops looks on this device.',
    language: 'Choose the language Store Ops shows you.',
    platforms: 'Give each order platform its own colour.',
    printer: 'Print shipping labels automatically from this computer.'
  };
  document.querySelectorAll('[data-store-settings-modal]').forEach((modal) => {
    const subtitle = modal.querySelector('.admin-settings-header > div > p');
    const nav = modal.querySelector('.admin-settings-nav');
    if (!subtitle || !nav) return;
    const scannerLine = subtitle.textContent.trim();
    const syncSubtitle = () => {
      const tab = nav.querySelector('[data-settings-tab].is-active')?.dataset.settingsTab || 'scanner';
      const line = settingsLines[tab] || scannerLine;
      const text = window.StoreOpsI18n?.t ? window.StoreOpsI18n.t(line) : line;
      if (subtitle.textContent !== text) subtitle.textContent = text;
    };
    new MutationObserver(syncSubtitle).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
    syncSubtitle();
  });

  // Phones: the bottom dock (Orders, Reprint, Settings, Menu). Menu opens the
  // sidebar as a full page; the rest use the handlers the pages already have.
  const dock = document.querySelector('[data-phone-dock]');
  const app = document.querySelector('.admin-app.admin-store-home');
  if (dock && app) {
    const settingsModal = document.querySelector('[data-store-settings-modal]');
    const reprintModal = document.querySelector('[data-reprint-modal]');
    const menuToggle = document.querySelector('.admin-store-sidebar-toggle');
    const settingsLaunch = document.querySelector('[data-open-store-settings]');
    const item = (key) => dock.querySelector(`[data-phone-dock-${key}]`);
    const menuOpen = () => app.classList.contains('is-sidebar-expanded');
    const settingsOpen = () => Boolean(settingsModal && !settingsModal.hidden);
    const reprintOpen = () => Boolean(window.StoreOpsReprint?.isOpen?.() || html.dataset.phonePage === 'reprint' || (reprintModal && !reprintModal.hidden));
    const closeMenu = () => { if (menuOpen()) menuToggle?.click(); };
    const closeSettings = () => { if (settingsOpen()) settingsModal.querySelector('[data-close-store-settings]')?.click(); };
    const closeReprint = () => {
      if (!reprintOpen()) return;
      if (window.StoreOpsReprint?.close) window.StoreOpsReprint.close();
      else reprintModal?.querySelector('[data-close-reprint-modal]')?.click();
    };
    const syncDock = () => {
      const key = settingsOpen() ? 'settings' : (menuOpen() ? 'menu' : (reprintOpen() ? 'reprint' : dock.dataset.phoneDockDefault));
      dock.querySelectorAll('.admin-phone-dock-item').forEach((link) => {
        const isActive = link.matches(`[data-phone-dock-${key}]`);
        link.classList.toggle('is-active', isActive);
        if (isActive) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
      item('menu')?.setAttribute('aria-expanded', String(menuOpen()));
    };
    item('orders')?.addEventListener('click', (event) => {
      // On the board itself, Orders just closes what is open on top of it.
      if (dock.dataset.phoneDockDefault !== 'orders') return;
      event.preventDefault();
      closeMenu();
      closeSettings();
      closeReprint();
    });
    // On the board the Reprint button carries data-open-reprint, which the board opens.
    item('reprint')?.addEventListener('click', () => { closeMenu(); closeSettings(); });
    item('settings')?.addEventListener('click', () => {
      closeReprint();
      if (settingsOpen()) return;
      closeMenu();
      settingsLaunch?.click();
    });
    item('menu')?.addEventListener('click', () => {
      closeSettings();
      closeReprint();
      menuToggle?.click();
    });
    new MutationObserver(syncDock).observe(app, { attributes: true, attributeFilter: ['class'] });
    [settingsModal, reprintModal].forEach((modal) => {
      if (modal) new MutationObserver(syncDock).observe(modal, { attributes: true, attributeFilter: ['hidden'] });
    });
    new MutationObserver(syncDock).observe(html, { attributes: true, attributeFilter: ['data-phone-page'] });
    document.addEventListener('storeops:reprint-open', syncDock);
    document.addEventListener('storeops:reprint-close', syncDock);
    syncDock();
  }

  if (!onComputer) return;

  // A highlight that glides to the selected Settings tab.
  document.querySelectorAll('.admin-settings-nav').forEach((nav) => {
    const rail = document.createElement('span');
    rail.className = 'admin-settings-rail';
    rail.setAttribute('aria-hidden', 'true');
    nav.prepend(rail);
    nav.classList.add('has-rail');
    const place = () => {
      const active = nav.querySelector('.admin-settings-tab.is-active');
      if (!active || !active.offsetHeight) { rail.style.opacity = '0'; return; }
      rail.style.opacity = '1';
      rail.style.height = `${active.offsetHeight}px`;
      rail.style.transform = `translateY(${active.offsetTop}px)`;
    };
    new MutationObserver(place).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
    if (window.ResizeObserver) new ResizeObserver(place).observe(nav);
    place();
    window.requestAnimationFrame(() => rail.classList.add('is-ready'));
  });

  // A hover highlight that glides between the sidebar links.
  document.querySelectorAll('.admin-store-sidebar-nav').forEach((nav) => {
    const glide = document.createElement('span');
    glide.className = 'admin-store-nav-glide';
    glide.setAttribute('aria-hidden', 'true');
    nav.prepend(glide);
    nav.classList.add('has-glide');
    let shown = false;
    nav.addEventListener('pointerover', (event) => {
      const item = event.target instanceof Element ? event.target.closest('.admin-store-nav-item') : null;
      if (!item || !nav.contains(item)) return;
      if (item.classList.contains('is-active')) { glide.classList.remove('is-on'); shown = false; return; }
      glide.style.height = `${item.offsetHeight}px`;
      if (!shown) {
        // Appear in place, then glide from there.
        glide.classList.remove('is-moving');
        glide.style.transform = `translateY(${item.offsetTop}px)`;
        void glide.offsetWidth;
        glide.classList.add('is-moving');
      } else {
        glide.style.transform = `translateY(${item.offsetTop}px)`;
      }
      glide.classList.add('is-on');
      shown = true;
    });
    nav.addEventListener('pointerleave', () => {
      glide.classList.remove('is-on');
      shown = false;
    });
  });

  // Orders top bar: "N listed" beside the title, and a red "<1h" number.
  const listed = document.querySelector('[data-listed-count]');
  const mirror = document.querySelector('[data-store-listed-mirror]');
  const critical = document.querySelector('[data-critical-count]');
  const criticalPill = critical?.closest('.admin-store-stat');
  const syncCounts = () => {
    if (listed && mirror) mirror.textContent = listed.textContent;
    if (critical && criticalPill) criticalPill.classList.toggle('is-hot', Number(critical.textContent) > 0);
  };
  [listed, critical].forEach((node) => {
    if (node) new MutationObserver(syncCounts).observe(node, { childList: true, characterData: true, subtree: true });
  });
  syncCounts();
});
