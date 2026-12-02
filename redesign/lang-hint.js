// Store Ops 2.0: a one-time note, in Bahasa Indonesia, for people using the app
// in English: Indonesian is available in Settings > Language.
// - Tapping the note switches the app to Indonesian and, after the reload,
//   opens Settings on the Language tab so they see where the switch lives.
// - "Tutup" dismisses it for good.
// It shows on pages with the navigation (sidebar on computers, the dock on
// phones) until one of the two happens. Written in Indonesian on purpose, so it
// is marked data-no-i18n.
(() => {
  const dismissedKey = 'jg-store-lang-hint-dismissed';
  const openLanguageKey = 'jg-store-open-language';

  const visible = (node) => Boolean(node) && window.getComputedStyle(node).display !== 'none' && node.getClientRects().length > 0;
  const isPhone = () => document.documentElement.dataset.device === 'phone';
  const navigation = () => (isPhone() ? document.querySelector('[data-phone-dock]') : document.querySelector('.admin-store-sidebar'));

  // After the switch: open Settings on the Language tab.
  const openLanguageSettings = () => {
    if (isPhone()) {
      const dockSettings = Array.from(document.querySelectorAll('[data-phone-dock-settings]')).find(visible);
      dockSettings?.click();
      return;
    }
    const launch = Array.from(document.querySelectorAll('[data-open-store-settings]')).find(visible);
    if (!launch) return;
    launch.click();
    window.setTimeout(() => {
      const modal = document.querySelector('[data-store-settings-modal]');
      modal?.querySelector('[data-settings-tab="language"]')?.click();
    }, 120);
  };

  let openLanguage = false;
  let dismissed = false;
  try {
    openLanguage = window.sessionStorage.getItem(openLanguageKey) === '1';
    if (openLanguage) window.sessionStorage.removeItem(openLanguageKey);
    dismissed = window.localStorage.getItem(dismissedKey) === '1';
  } catch (_error) {
    return; // Without storage the note would come back on every page.
  }

  const show = () => {
    if (dismissed || !window.StoreOpsI18n || window.StoreOpsI18n.lang !== 'en') return;
    if (!visible(navigation())) return;

    const toast = document.createElement('div');
    toast.className = 'so-lang-hint';
    toast.setAttribute('role', 'status');
    toast.setAttribute('lang', 'id');
    toast.dataset.noI18n = '';
    toast.innerHTML = `
      <button type="button" class="so-lang-hint-switch">
        <span class="so-lang-hint-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg></span>
        <span class="so-lang-hint-copy"><strong>Bahasa Indonesia sudah tersedia.</strong><span>Ganti sekarang di Pengaturan&nbsp;›&nbsp;Bahasa.</span></span>
      </button>
      <button type="button" class="so-lang-hint-close">Tutup</button>`;
    const remember = () => {
      try { window.localStorage.setItem(dismissedKey, '1'); } catch (_error) { /* Hidden for this page anyway. */ }
    };
    toast.querySelector('.so-lang-hint-switch').addEventListener('click', () => {
      remember();
      try { window.sessionStorage.setItem(openLanguageKey, '1'); } catch (_error) { /* Switch anyway. */ }
      window.StoreOpsI18n.set('id');
    });
    toast.querySelector('.so-lang-hint-close').addEventListener('click', () => {
      remember();
      toast.classList.remove('is-visible');
      window.setTimeout(() => toast.remove(), 450);
    });
    document.body.appendChild(toast);
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => toast.classList.add('is-visible')));
  };

  const start = () => {
    if (openLanguage) window.setTimeout(openLanguageSettings, 450);
    else window.setTimeout(show, 900);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
