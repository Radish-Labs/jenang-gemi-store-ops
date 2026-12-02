// Tapping your name opens the account menu (Log out / switch account, and for
// admins the employee profiles) instead of the new-profile form.
document.addEventListener('DOMContentLoaded', () => {
  const menu = document.querySelector('[data-account-menu]');
  if (!menu) return;
  const open = () => {
    // A narrow computer draws the sidebar over the page; close it first. On a
    // phone the account sheet opens over the Menu page, which stays behind it.
    const backdrop = document.querySelector('[data-store-sidebar-backdrop]');
    if (backdrop && !backdrop.hidden && document.documentElement.dataset.device !== 'phone') backdrop.click();
    menu.hidden = false;
    menu.querySelector('.admin-account-logout')?.focus();
  };
  const close = () => { menu.hidden = true; };
  document.querySelectorAll('[data-open-account-menu]').forEach((button) => button.addEventListener('click', open));
  menu.querySelectorAll('[data-close-account-menu], [data-open-team]').forEach((node) => node.addEventListener('click', close));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) close();
  });
});
