(() => {
  const form = document.querySelector('[data-employee-login-form]');
  const username = form?.querySelector('[data-employee-username-input]');
  const employeeId = form?.querySelector('[data-employee-id-input]');
  const password = form?.querySelector('#admin_code');
  const tiles = Array.from(form?.querySelectorAll('[data-employee-login-id]') || []);
  const ring = form?.querySelector('[data-employee-login-ring]');
  const accountField = form?.querySelector('[data-login-account]');
  const accountToggle = form?.querySelector('[data-login-account-toggle]');
  if (!username || !employeeId) return;

  // The ring glides to the chosen avatar; it hides when the typed ID matches no one.
  const placeRing = (selected) => {
    if (!ring) return;
    if (!selected) { ring.classList.remove('is-on'); return; }
    const x = selected.offsetLeft + (selected.offsetWidth - ring.offsetWidth) / 2;
    const y = selected.offsetTop - (ring.offsetHeight - (selected.firstElementChild?.offsetHeight || ring.offsetHeight)) / 2;
    ring.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    ring.classList.add('is-on');
  };

  // "Use another account ID" shows the account field under the avatars.
  const setAccountOpen = (open, { focus = false } = {}) => {
    if (!accountField || !accountToggle) return;
    accountField.classList.toggle('is-collapsed', !open);
    accountToggle.setAttribute('aria-expanded', String(open));
    accountToggle.textContent = open ? 'Hide account ID' : 'Use another account ID';
    if (open && focus) window.setTimeout(() => username.focus(), 60);
  };

  const findTile = () => {
    const value = username.value.trim().toLowerCase();
    const exact = tiles.find(tile => tile.dataset.employeeLoginId.toLowerCase() === value);
    if (exact) return exact;
    const legacy = tiles.filter(tile => tile.dataset.employeeLoginName.toLowerCase() === value);
    return legacy.length === 1 ? legacy[0] : null;
  };
  const syncIdentity = () => {
    const selected = findTile();
    employeeId.value = selected?.dataset.employeeLoginId || '';
    tiles.forEach(tile => {
      const active = tile === selected;
      tile.classList.toggle('is-active', active);
      tile.setAttribute('aria-pressed', String(active));
    });
    username.setCustomValidity(selected ? '' : 'Choose a valid employee account.');
    accountField?.classList.toggle('is-invalid', !selected && username.value.trim() !== '');
    placeRing(selected);
    return selected;
  };
  tiles.forEach(tile => tile.addEventListener('click', () => {
    const changed = employeeId.value !== tile.dataset.employeeLoginId;
    username.value = tile.dataset.employeeLoginId;
    syncIdentity();
    if (changed && password) password.value = '';
    password?.focus();
  }));
  accountToggle?.addEventListener('click', () => {
    setAccountOpen(accountField?.classList.contains('is-collapsed'), { focus: true });
  });
  username.addEventListener('input', syncIdentity);
  username.addEventListener('change', syncIdentity);
  // Do not block a subsequent browser autofill with a stale custom error.
  password?.addEventListener('input', syncIdentity);
  form.addEventListener('submit', event => {
    const selected = syncIdentity();
    if (!selected) {
      event.preventDefault();
      setAccountOpen(true);
      username.reportValidity();
      return;
    }
    username.value = selected.dataset.employeeLoginId;
  });
  window.addEventListener('pageshow', syncIdentity);
  window.addEventListener('resize', () => placeRing(findTile()));
  document.fonts?.ready.then(() => placeRing(findTile()));
  syncIdentity();
  // Glide only after the first placement, so the ring does not fly in on load.
  window.requestAnimationFrame(() => ring?.classList.add('is-ready'));
})();
