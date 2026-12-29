<?php
declare(strict_types=1);

require_once __DIR__ . '/store-ops-version.php';
require_once __DIR__ . '/auth-runtime.php';

function jg_store_ops_shell_attr(array $attributes): string
{
    $chunks = [];
    foreach ($attributes as $name => $value) {
        if ($value === false || $value === null) {
            continue;
        }
        if ($value === true) {
            $chunks[] = htmlspecialchars((string) $name, ENT_QUOTES, 'UTF-8');
            continue;
        }
        $chunks[] = sprintf(
            '%s="%s"',
            htmlspecialchars((string) $name, ENT_QUOTES, 'UTF-8'),
            htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8')
        );
    }

    return $chunks === [] ? '' : ' ' . implode(' ', $chunks);
}

function jg_store_ops_shell_svg(string $name): string
{
    // Store Ops 2.0 icons: rounded, low-detail 2px line icons (stroke set in CSS).
    $paths = [
        'orders' => '<path d="M7 6h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zM4 10.5h16M10 14h4"/>',
        'order-records' => '<path d="M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM12 8v4l2.5 1.5"/>',
        'inventory' => '<path d="M12 4 20 8l-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4"/>',
        'returns' => '<path d="M9 15l-4-4 4-4M5 11h9a4 4 0 0 1 0 8h-2"/>',
        'stock-adjust' => '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10"/>',
        'sku-db' => '<path d="M4.5 11.2V6.5a2 2 0 0 1 2-2h4.7a2 2 0 0 1 1.4.6l6.8 6.8a2 2 0 0 1 0 2.8l-4.7 4.7a2 2 0 0 1-2.8 0l-6.8-6.8a2 2 0 0 1-.6-1.4zM8.5 8.5h.01"/>',
        'walk-ins' => '<path d="M6 8h12l-1 11a1.5 1.5 0 0 1-1.5 1.4h-7A1.5 1.5 0 0 1 7 19zM9 8V7a3 3 0 0 1 6 0v1"/>',
        'invoice-printer' => '<path d="M7 9V5h10v4M7 17H6a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-1M8 14h8v6H8z"/>',
        'invoice-records' => '<path d="M6 4h12v16l-3-2-3 2-3-2-3 2zM9 9h6M9 13h4"/>',
        'integrations' => '<path d="M10 14l4-4M8.5 11.5 7 13a3 3 0 0 0 4.2 4.2l1.5-1.5M15.5 12.5 17 11a3 3 0 0 0-4.2-4.2l-1.5 1.5"/>',
        'phone-app' => '<path d="M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 18h2"/>',
        'reprint' => '<path d="M19 12a7 7 0 1 1-2-4.9M19 5v3.5h-3.5"/>',
        'settings' => '<path d="M10.6 3.6a2.8 2.8 0 0 1 2.8 0l5 2.9a2.8 2.8 0 0 1 1.4 2.4v5.8a2.8 2.8 0 0 1-1.4 2.4l-5 2.9a2.8 2.8 0 0 1-2.8 0l-5-2.9a2.8 2.8 0 0 1-1.4-2.4V8.9a2.8 2.8 0 0 1 1.4-2.4zM14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z"/>',
        'panel' => '<rect x="4" y="5" width="16" height="14" rx="3.5"/><path d="M9.5 5v14"/><path class="admin-store-panel-chevron" d="M16 10l-2 2 2 2"/>',
        'moon' => '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
        'sun' => '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
        'globe' => '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.5 12h17M12 3c2.4 2.6 3.6 5.6 3.6 9s-1.2 6.4-3.6 9c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3z"/>',
        'printer' => '<path d="M7 9V5h10v4M7 17H6a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-1M8 14h8v6H8z"/>',
        'logout' => '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>',
        'team' => '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
        'close' => '<path d="M6 6l12 12M18 6 6 18"/>',
        'back' => '<path d="m15 18-6-6 6-6"/>',
        'plus' => '<path d="M12 5v14M5 12h14"/>',
        'check' => '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
        'chevron' => '<path d="m9 18 6-6-6-6"/>',
    ];

    return '<svg viewBox="0 0 24 24" aria-hidden="true">' . ($paths[$name] ?? $paths['panel']) . '</svg>';
}

/**
 * The script for the 2.0 shell controls (top-bar theme switch, Settings >
 * Language, the sidebar's gliding hover), loaded from the sidebar on every page.
 */
function jg_store_ops_shell_ui_script(string $rootPrefix): string
{
    $version = (string) @filemtime(__DIR__ . '/redesign/shell.js');

    return '<script src="' . htmlspecialchars($rootPrefix . 'redesign/shell.js?v=' . urlencode($version ?: '1'), ENT_QUOTES, 'UTF-8') . '" defer></script>';
}

/**
 * Phones: the floating bottom dock (Orders, Reprint, Settings, Menu) that
 * replaces the drawer. It sits inside the sidebar, which becomes the Menu page
 * on phones; redesign/shell.js wires the buttons to the existing handlers.
 * On the Orders board Reprint opens the board's Reprint flow
 * ([data-open-reprint]); elsewhere it goes where the drawer's Reprint goes.
 */
function jg_store_ops_phone_dock(string $rootPrefix, string $active, bool $onBoard): string
{
    $icon = static fn(string $path): string => '<span class="admin-phone-dock-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="' . $path . '"/></svg></span>';
    $orders = $icon('M7 6h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zM4 10.5h16M10 14h4');
    $reprint = $icon('M5 12a7 7 0 1 0 2-4.9M5 5v3.5h3.5');
    $settings = $icon('M10.6 3.6a2.8 2.8 0 0 1 2.8 0l5 2.9a2.8 2.8 0 0 1 1.4 2.4v5.8a2.8 2.8 0 0 1-1.4 2.4l-5 2.9a2.8 2.8 0 0 1-2.8 0l-5-2.9a2.8 2.8 0 0 1-1.4-2.4V8.9a2.8 2.8 0 0 1 1.4-2.4zM14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z');
    $menu = $icon('M6.5 4.5h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2zM15.5 4.5h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2zM6.5 13.5h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2zM15.5 13.5h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2z');
    $href = static fn(string $path): string => htmlspecialchars($rootPrefix . $path, ENT_QUOTES, 'UTF-8');
    $on = static fn(string $key): string => $key === $active ? ' is-active' : '';

    $html = '<nav class="admin-phone-dock" data-phone-dock data-phone-dock-default="' . htmlspecialchars($active, ENT_QUOTES, 'UTF-8') . '" aria-label="Main navigation">';
    $html .= '<a class="admin-phone-dock-item' . $on('orders') . '" href="' . $href('dashboard/') . '" data-phone-dock-orders' . ($active === 'orders' ? ' aria-current="page"' : '') . '>' . $orders . '<span>Orders</span></a>';
    $html .= $onBoard
        ? '<button type="button" class="admin-phone-dock-item' . $on('reprint') . '" data-phone-dock-reprint data-open-reprint>' . $reprint . '<span>Reprint</span></button>'
        : '<a class="admin-phone-dock-item' . $on('reprint') . '" href="' . $href('dashboard/print-label/') . '" data-phone-dock-reprint>' . $reprint . '<span>Reprint</span></a>';
    $html .= '<button type="button" class="admin-phone-dock-item' . $on('settings') . '" data-phone-dock-settings>' . $settings . '<span>Settings</span></button>';
    $html .= '<button type="button" class="admin-phone-dock-item' . $on('menu') . '" data-phone-dock-menu aria-controls="store-navigation" aria-expanded="false">' . $menu . '<span>Menu</span></button>';
    $html .= '</nav>';

    return $html;
}

/** Top-bar button that flips between the dark and light theme. */
function jg_store_ops_theme_toggle(): string
{
    return '<button type="button" class="admin-store-theme-toggle" data-store-theme-toggle aria-label="Switch to light theme" title="Switch to light theme">'
        . '<span class="admin-store-theme-moon">' . jg_store_ops_shell_svg('moon') . '</span>'
        . '<span class="admin-store-theme-sun">' . jg_store_ops_shell_svg('sun') . '</span>'
        . '</button>';
}

function jg_store_ops_shell_nav_items(string $rootPrefix): array
{
    return [
        ['key' => 'orders', 'label' => 'Orders', 'href' => $rootPrefix . 'dashboard/', 'title' => 'Orders'],
        ['key' => 'order-records', 'label' => 'Order Records', 'href' => $rootPrefix . 'order-records/', 'title' => 'Processed Order Records'],
        ['type' => 'separator', 'label' => 'Inventory tools'],
        ['key' => 'inventory', 'label' => 'Inventory', 'href' => $rootPrefix . 'inventory/', 'title' => 'Inventory'],
        ['key' => 'returns', 'label' => 'Returns', 'href' => $rootPrefix . 'returns/', 'title' => 'Returns'],
        ['key' => 'stock-adjust', 'label' => 'Stock Adjust', 'href' => $rootPrefix . 'stock-adjust/', 'title' => 'Stock Adjust'],
        ['key' => 'sku-db', 'label' => 'SKU catalog', 'href' => $rootPrefix . 'sku-db/', 'title' => 'SKU catalog'],
        ['type' => 'separator', 'label' => 'Counter sales and documents'],
        ['key' => 'walk-ins', 'label' => 'Walk Ins', 'href' => $rootPrefix . 'walk-ins/', 'title' => 'Walk Ins'],
        ['key' => 'invoice-printer', 'label' => 'Invoice Printer', 'href' => $rootPrefix . 'invoice-printer/', 'title' => 'Invoice Printer'],
        ['key' => 'invoice-records', 'label' => 'Invoice Records', 'href' => $rootPrefix . 'invoice-records/', 'title' => 'Invoice Records'],
        ['type' => 'separator', 'label' => 'System tools'],
        ['key' => 'integrations', 'label' => 'Integrations', 'href' => $rootPrefix . 'integrations/', 'title' => 'Integrations'],
    ];
}

function jg_store_ops_shell_employee(): array
{
    $name = jg_admin_current_employee_name();
    $initial = strtoupper(substr(trim($name), 0, 1)) ?: 'O';

    return [
        'id' => jg_admin_current_employee_id(),
        'name' => $name,
        'initial' => $initial,
        'can_manage' => jg_admin_can_manage_employee_profiles(),
    ];
}

/**
 * Tapping your name opens this: who is signed in, Log out (to switch account)
 * and, for admins, the employee profiles.
 */
function jg_store_ops_account_menu(array $employee, string $rootPrefix): void
{
    $name = htmlspecialchars((string) ($employee['name'] ?? ''), ENT_QUOTES, 'UTF-8');
    $id = htmlspecialchars((string) ($employee['id'] ?? ''), ENT_QUOTES, 'UTF-8');
    $initial = htmlspecialchars((string) ($employee['initial'] ?? 'O'), ENT_QUOTES, 'UTF-8');
    $logout = htmlspecialchars($rootPrefix . 'logout/', ENT_QUOTES, 'UTF-8');
    $script = htmlspecialchars($rootPrefix . 'account-menu.js?v=' . urlencode((string) @filemtime(__DIR__ . '/account-menu.js')), ENT_QUOTES, 'UTF-8');
    ?>
        <div class="admin-modal-shell admin-account-menu" data-account-menu hidden>
            <div class="admin-modal-backdrop" data-close-account-menu></div>
            <section class="admin-modal-card admin-account-card" role="dialog" aria-modal="true" aria-labelledby="account-menu-title">
                <div class="admin-account-who">
                    <span class="admin-store-profile-avatar" aria-hidden="true"><?php echo $initial; ?></span>
                    <strong id="account-menu-title" data-no-i18n><?php echo $name; ?></strong>
                    <span>Signed in as <code data-no-i18n><?php echo $id; ?></code></span>
                </div>
                <a class="admin-primary-btn admin-account-logout" href="<?php echo $logout; ?>">
                    <?php echo jg_store_ops_shell_svg('logout'); ?>
                    Log out
                </a>
                <?php $person = JgStaffPass::person(); ?>
                <?php if ($person !== null): ?>
                    <p class="admin-account-note"><span>This device stays signed in until</span> <span data-no-i18n><?php echo (new DateTime('@' . $person['until']))->setTimezone(new DateTimeZone('Asia/Jakarta'))->format('d/m/Y'); ?></span></p>
                    <a class="admin-ghost-btn" href="<?php echo htmlspecialchars(jg_admin_accounts_address(), ENT_QUOTES, 'UTF-8'); ?>">
                        <?php echo jg_store_ops_shell_svg('team'); ?>
                        <?php echo $person['master'] || isset($person['access']['team']) ? 'Team accounts' : 'My account'; ?>
                    </a>
                <?php else: ?>
                <p class="admin-account-note"><span class="admin-account-note-switch">Then choose any account to sign in.</span> This device stays signed in for 30 days until you log out.</p>
                <?php endif; ?>
                <?php if (!empty($employee['can_manage'])): ?>
                    <button type="button" class="admin-ghost-btn" data-open-team>
                        <?php echo jg_store_ops_shell_svg('team'); ?>
                        Team accounts
                    </button>
                <?php endif; ?>
                <button type="button" class="admin-ghost-btn admin-account-cancel" data-close-account-menu>Cancel</button>
            </section>
        </div>
        <?php if (!empty($employee['can_manage'])): ?>
            <?php jg_store_ops_team_modal($rootPrefix); ?>
        <?php endif; ?>
        <script src="<?php echo $script; ?>" defer></script>
        <script src="<?php echo htmlspecialchars($rootPrefix . 'settings-phone.js?v=' . urlencode((string) @filemtime(__DIR__ . '/settings-phone.js')), ENT_QUOTES, 'UTF-8'); ?>" defer></script>
    <?php
}

/**
 * Team accounts: a list of everyone. Tap a person to rename them, change
 * their PIN, turn sign-in off or delete them. Adding someone is its own step.
 */
function jg_store_ops_team_modal(string $rootPrefix): void
{
    $endpoint = htmlspecialchars($rootPrefix . 'api/employees-v2/', ENT_QUOTES, 'UTF-8');
    $script = htmlspecialchars($rootPrefix . 'team-accounts.js?v=' . urlencode((string) @filemtime(__DIR__ . '/team-accounts.js')), ENT_QUOTES, 'UTF-8');
    ?>
        <div class="admin-modal-shell admin-team-modal" data-team-modal data-endpoint="<?php echo $endpoint; ?>" hidden>
            <div class="admin-modal-backdrop" data-close-team></div>
            <section class="admin-modal-card admin-team-card" role="dialog" aria-modal="true" aria-labelledby="team-title">
                <header class="admin-team-head">
                    <button type="button" class="admin-team-back" data-team-back aria-label="Back to the team" hidden>
                        <?php echo jg_store_ops_shell_svg('back'); ?>
                    </button>
                    <h3 id="team-title" data-team-title>Team accounts</h3>
                    <button type="button" class="admin-team-close" data-close-team aria-label="Close">
                        <?php echo jg_store_ops_shell_svg('close'); ?>
                    </button>
                </header>

                <div class="admin-team-view" data-team-list-view>
                    <div class="admin-team-list" data-team-list><p class="admin-team-empty">Loading…</p></div>
                    <button type="button" class="admin-primary-btn admin-team-add" data-team-add>
                        <?php echo jg_store_ops_shell_svg('plus'); ?>
                        Add person
                    </button>
                </div>

                <form class="admin-team-view admin-team-form" data-team-form autocomplete="off" hidden>
                    <div class="admin-team-person" data-team-person hidden>
                        <span class="admin-store-profile-avatar" data-team-person-initial aria-hidden="true"></span>
                        <div>
                            <strong data-team-person-name data-no-i18n></strong>
                            <span data-team-person-id></span>
                        </div>
                    </div>
                    <label class="admin-team-field">
                        <span>Name</span>
                        <input class="admin-settings-input" name="display_name" type="text" autocomplete="off" maxlength="120" required>
                    </label>
                    <label class="admin-team-field" data-team-id-field>
                        <span>Sign-in ID</span>
                        <input class="admin-settings-input" name="id" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="64" required>
                        <small>Made from the name. Can't be changed later.</small>
                    </label>
                    <label class="admin-team-field">
                        <span data-team-pin-label>PIN</span>
                        <input class="admin-settings-input" name="pin" type="password" inputmode="numeric" autocomplete="new-password" minlength="4" maxlength="128">
                        <small data-team-pin-help></small>
                    </label>
                    <label class="admin-team-switch">
                        <input type="checkbox" name="active" checked>
                        <span><strong>Can sign in</strong><small>Turn off to hide them from the sign-in screen.</small></span>
                    </label>
                    <p class="admin-form-error" data-team-error hidden></p>
                    <button type="submit" class="admin-primary-btn admin-team-save" data-team-save>Save</button>
                    <div class="admin-team-danger" data-team-danger hidden>
                        <button type="button" class="admin-team-delete" data-team-delete>Delete account</button>
                        <p data-team-delete-note></p>
                    </div>
                </form>
            </section>
        </div>
        <script src="<?php echo $script; ?>" defer></script>
    <?php
}

function jg_store_ops_shell_open(array $options = []): void
{
    $rootPrefix = (string) ($options['root_prefix'] ?? '../');
    $GLOBALS['jg_store_ops_shell_root_prefix'] = $rootPrefix;
    $active = (string) ($options['active'] ?? '');
    $title = (string) ($options['title'] ?? 'Store Ops');
    // 'eyebrow' is still accepted from the pages but no longer shown (2.0 has no kickers).
    $description = (string) ($options['description'] ?? '');
    // 'indicator' is still accepted too; the 2.0 top bar shows the title only.
    $appClass = trim('admin-store-home admin-store-shell ' . (string) ($options['app_class'] ?? ''));
    $appAttributes = is_array($options['app_attributes'] ?? null) ? $options['app_attributes'] : [];
    $employee = jg_store_ops_shell_employee();

    $attributes = array_merge([
        'class' => 'admin-app ' . $appClass,
        'data-store-shell' => true,
        'data-store-active' => $active,
        'data-employee-id' => $employee['id'],
        'data-employee-name' => $employee['name'],
        'data-employee-profiles-endpoint' => $rootPrefix . 'api/employees-v2/',
        'data-scan-bridge-endpoint' => $rootPrefix . 'api/scan-bridge/',
        'data-scan-serial-endpoint' => $rootPrefix . 'api/scan-serial/',
    ], $appAttributes);
    ?>
    <div class="admin-build-badge" aria-label="Store build version">Build <?php echo htmlspecialchars(JG_STORE_OPS_BUILD, ENT_QUOTES, 'UTF-8'); ?></div>
    <div<?php echo jg_store_ops_shell_attr($attributes); ?>>
        <div class="admin-backdrop admin-backdrop-a"></div>
        <div class="admin-backdrop admin-backdrop-b"></div>
        <button type="button" class="admin-store-sidebar-backdrop" data-store-sidebar-backdrop aria-label="Close navigation" tabindex="-1" hidden></button>

        <aside class="admin-store-sidebar" data-store-sidebar id="store-navigation">
            <header class="admin-store-sidebar-head">
                <button type="button" class="admin-store-sidebar-toggle" data-store-sidebar-toggle aria-controls="store-navigation" aria-expanded="true" title="Collapse navigation">
                    <?php echo jg_store_ops_shell_svg('panel'); ?>
                </button>
                <span class="admin-store-sidebar-brand-copy">
                    <strong>Store Ops</strong>
                    <small>Processing only</small>
                </span>
            </header>

            <nav class="admin-store-sidebar-nav" aria-label="Store Ops navigation">
                <?php foreach (jg_store_ops_shell_nav_items($rootPrefix) as $item): ?>
                    <?php if (($item['type'] ?? '') === 'separator'): ?>
                        <span class="admin-store-nav-divider" role="separator" aria-label="<?php echo htmlspecialchars((string) $item['label'], ENT_QUOTES, 'UTF-8'); ?>"></span>
                        <?php continue; ?>
                    <?php endif; ?>
                    <?php $isActive = $active === $item['key']; ?>
                    <a class="admin-store-nav-item<?php echo $isActive ? ' is-active' : ''; ?>" href="<?php echo htmlspecialchars($item['href'], ENT_QUOTES, 'UTF-8'); ?>"<?php echo $isActive ? ' aria-current="page"' : ''; ?> title="<?php echo htmlspecialchars($item['title'], ENT_QUOTES, 'UTF-8'); ?>">
                        <?php echo jg_store_ops_shell_svg($item['key']); ?>
                        <span><?php echo htmlspecialchars($item['label'], ENT_QUOTES, 'UTF-8'); ?></span>
                    </a>
                <?php endforeach; ?>
            </nav>

            <div class="admin-store-sidebar-tools">
                <button type="button" class="admin-store-nav-item admin-store-app-promo" data-open-phone-app title="New: get the phone app">
                    <?php echo jg_store_ops_shell_svg('phone-app'); ?>
                    <span class="admin-store-app-promo-copy"><strong>New: Phone app</strong><small>Orders on your phone</small></span>
                    <i class="admin-store-app-promo-dot" aria-hidden="true"></i>
                </button>
                <a class="admin-store-nav-item" href="<?php echo htmlspecialchars($rootPrefix . 'dashboard/print-label/', ENT_QUOTES, 'UTF-8'); ?>" title="Reprint label">
                    <?php echo jg_store_ops_shell_svg('reprint'); ?>
                    <span>Reprint</span>
                </a>
                <script src="<?php echo htmlspecialchars($rootPrefix . 'phone-app-install.js?v=' . urlencode((string) @filemtime(__DIR__ . '/phone-app-install.js')), ENT_QUOTES, 'UTF-8'); ?>" defer></script>
                <?php echo jg_store_ops_shell_ui_script($rootPrefix); ?>
            </div>

            <footer class="admin-store-sidebar-footer">
                <button type="button" class="admin-store-sidebar-profile" data-open-account-menu aria-label="Account: log out or switch" title="Account">
                        <span class="admin-store-profile-avatar"><?php echo htmlspecialchars($employee['initial'], ENT_QUOTES, 'UTF-8'); ?></span>
                        <span class="admin-store-profile-copy">
                            <strong data-no-i18n><?php echo htmlspecialchars($employee['name'], ENT_QUOTES, 'UTF-8'); ?></strong>
                            <small>Operator</small>
                        </span>
                    </button>
                <button type="button" class="admin-store-nav-item admin-store-settings-launch" data-open-store-settings title="Settings">
                    <?php echo jg_store_ops_shell_svg('settings'); ?>
                    <span>Settings</span>
                </button>
                <p class="admin-sidebar-build">Build <?php echo htmlspecialchars(JG_STORE_OPS_BUILD, ENT_QUOTES, 'UTF-8'); ?></p>
            </footer>
            <?php echo jg_store_ops_phone_dock($rootPrefix, 'none', false); ?>
        </aside>

        <div class="admin-store-workspace">
            <header class="admin-topbar admin-store-topbar admin-store-shell-topbar">
                <button type="button" class="admin-store-mobile-menu" data-store-sidebar-toggle aria-controls="store-navigation" aria-expanded="true" aria-label="Open navigation">
                    <?php echo jg_store_ops_shell_svg('panel'); ?>
                </button>
                <section class="admin-store-page-title">
                    <h1><?php echo htmlspecialchars($title, ENT_QUOTES, 'UTF-8'); ?></h1>
                    <?php if ($description !== ''): ?>
                        <p><?php echo htmlspecialchars($description, ENT_QUOTES, 'UTF-8'); ?></p>
                    <?php endif; ?>
                </section>
                <div class="admin-topbar-actions">
                    <?php echo jg_store_ops_theme_toggle(); ?>
                    <button type="button" class="admin-store-header-profile" data-open-account-menu aria-label="Account: log out or switch" title="Account">
                            <span class="admin-store-profile-avatar"><?php echo htmlspecialchars($employee['initial'], ENT_QUOTES, 'UTF-8'); ?></span>
                            <span class="admin-store-profile-copy">
                                <strong><?php echo htmlspecialchars($employee['name'], ENT_QUOTES, 'UTF-8'); ?></strong>
                                <small>Operator</small>
                            </span>
                        </button>
                </div>
            </header>
    <?php
}

function jg_store_ops_mobile_scanner_settings_section(string $rootPrefix): void
{
    $mobileScannerSettingsJsVersion = (string) @filemtime(__DIR__ . '/mobile-scanner-settings.js');
    ?>
                            <div class="admin-mobile-scanner-settings" data-mobile-scanner-settings data-mobile-scanner-url="<?php echo htmlspecialchars($rootPrefix . 'dashboard/', ENT_QUOTES, 'UTF-8'); ?>" data-mobile-scanner-endpoint="<?php echo htmlspecialchars($rootPrefix . 'api/mobile-scanner/', ENT_QUOTES, 'UTF-8'); ?>" data-store-root="<?php echo htmlspecialchars($rootPrefix, ENT_QUOTES, 'UTF-8'); ?>">
                                <div class="admin-settings-section-head">
                                    <span class="admin-settings-section-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg></span>
                                    <div>
                                        <h4>Mobile scanner</h4>
                                        <p>No USB scanner? Use a phone camera instead. The phone scans for whoever is signed in with the same profile.</p>
                                        <p class="admin-mobile-scanner-mode" data-mobile-scanner-mode>This computer uses the <strong>USB scanner</strong>.</p>
                                    </div>
                                </div>
                                <div class="admin-scanner-health-actions admin-mobile-scanner-actions">
                                    <button type="button" class="admin-primary-btn" data-mobile-scanner-open aria-expanded="false">
                                        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg>
                                        Use mobile scanner
                                    </button>
                                    <button type="button" class="admin-ghost-btn" data-mobile-scanner-usb hidden>
                                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M7 12h10"/></svg>
                                        Switch back to USB scanner
                                    </button>
                                </div>
                                <div class="admin-mobile-scanner-card" data-mobile-scanner-card hidden>
                                    <div class="admin-mobile-scanner-qr" data-mobile-scanner-qr aria-hidden="true"></div>
                                    <div class="admin-mobile-scanner-steps">
                                        <ol>
                                            <li>Scan this QR code with the phone, or open the link below.</li>
                                            <li>Sign in with the same profile<strong data-mobile-scanner-profile></strong>.</li>
                                            <li>Tap <strong>Install app</strong> on the phone (iPhone: Share, then Add to Home Screen) so it opens with one tap every day.</li>
                                            <li>Press <strong>Lanjut</strong> on an order here. The phone camera opens and is ready to scan.</li>
                                        </ol>
                                        <div class="admin-mobile-scanner-link">
                                            <code data-mobile-scanner-link></code>
                                            <button type="button" class="admin-ghost-btn" data-mobile-scanner-copy>Copy link</button>
                                        </div>
                                        <p class="admin-mobile-scanner-phone" data-mobile-scanner-phone>Checking for a phone…</p>
                                    </div>
                                </div>
                                <script src="<?php echo htmlspecialchars($rootPrefix . 'mobile-scanner-settings.js?v=' . urlencode($mobileScannerSettingsJsVersion ?: '1'), ENT_QUOTES, 'UTF-8'); ?>" defer></script>
                                <script src="<?php echo htmlspecialchars($rootPrefix . 'store-device.js?v=' . urlencode((string) @filemtime(__DIR__ . '/store-device.js')), ENT_QUOTES, 'UTF-8'); ?>" defer></script>
                                <script src="<?php echo htmlspecialchars($rootPrefix . 'print-station.js?v=' . urlencode((string) @filemtime(__DIR__ . '/print-station.js')), ENT_QUOTES, 'UTF-8'); ?>" defer></script>
                            </div>
    <?php
}

/**
 * Settings > Language: English or Bahasa Indonesia (redesign/i18n.js). Both
 * Settings variants (the Orders page and the shared shell) list it just before
 * Label printer, so the print-helper tab and panel functions print it first.
 */
function jg_store_ops_language_settings_tab(): void
{
    ?>
                        <button type="button" class="admin-settings-tab" data-settings-tab="language" aria-selected="false">
                            <span class="admin-settings-tab-icon" aria-hidden="true"><?php echo jg_store_ops_shell_svg('globe'); ?></span>
                            <span><strong>Language</strong><small>Interface language</small></span>
                            <svg class="admin-settings-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
                        </button>
    <?php
}

function jg_store_ops_language_settings_panel(): void
{
    $languages = [
        ['en', 'English', 'English'],
        ['id', 'Bahasa Indonesia', 'Indonesian'],
    ];
    ?>
                        <section class="admin-settings-panel" data-settings-panel="language" data-language-panel hidden>
                            <div class="admin-language-grid" role="group" aria-label="Interface language">
                                <?php foreach ($languages as [$code, $name, $english]): ?>
                                    <button type="button" class="admin-language-option" data-language-option="<?php echo $code; ?>" aria-pressed="false">
                                        <span class="admin-language-code" aria-hidden="true" data-no-i18n><?php echo strtoupper($code); ?></span>
                                        <span class="admin-language-copy"><strong data-no-i18n><?php echo $name; ?></strong><small><?php echo $english; ?></small></span>
                                        <span class="admin-language-check" aria-hidden="true"><?php echo jg_store_ops_shell_svg('check'); ?></span>
                                    </button>
                                <?php endforeach; ?>
                            </div>
                            <p class="admin-language-note">Order data, product names and SKUs stay as they are.</p>
                        </section>
    <?php
}

function jg_store_ops_print_helper_settings_tab(): void
{
    jg_store_ops_language_settings_tab();
    ?>
                        <button type="button" class="admin-settings-tab" data-settings-tab="printer" aria-selected="false">
                            <span class="admin-settings-tab-icon" aria-hidden="true"><?php echo jg_store_ops_shell_svg('printer'); ?></span>
                            <span><strong>Label printer</strong><small>Automatic printing</small></span>
                            <svg class="admin-settings-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
                        </button>
    <?php
}

function jg_store_ops_print_helper_settings_panel(string $rootPrefix): void
{
    $printHelperJsVersion = (string) @filemtime(__DIR__ . '/print-helper.js');
    jg_store_ops_language_settings_panel();
    ?>
                        <section class="admin-settings-panel" data-settings-panel="printer" data-print-helper-panel hidden>
                            <div class="admin-settings-section-head">
                                <span class="admin-settings-section-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 14h10v7H7z"/></svg></span>
                                <div>
                                    <h4>Automatic label printing</h4>
                                    <p>With the print helper installed on this Windows computer, a label prints as soon as the last item is scanned and the order completes once the printer has taken it.</p>
                                </div>
                            </div>

                            <div class="admin-scanner-health-card" data-print-helper-health>
                                <i aria-hidden="true"></i>
                                <div>
                                    <strong data-print-helper-title>Print helper not checked</strong>
                                    <span data-print-helper-detail>Press Recheck to look for the helper on this computer.</span>
                                </div>
                            </div>

                            <div class="admin-print-helper-options" data-print-helper-options hidden>
                                <label class="admin-print-helper-toggle">
                                    <input type="checkbox" data-print-helper-enabled>
                                    <span><strong>Print labels automatically on this computer</strong><small>Turn off to go back to the browser print dialog.</small></span>
                                </label>
                                <label class="admin-print-helper-field">
                                    <span>Label printer</span>
                                    <select class="admin-settings-input" data-print-helper-printer></select>
                                </label>
                                <label class="admin-print-helper-toggle">
                                    <input type="checkbox" data-print-helper-fit>
                                    <span><strong>Scale the label to fill the paper</strong><small>Leave off when labels already print at the right size.</small></span>
                                </label>
                            </div>

                            <div class="admin-settings-section-head">
                                <div>
                                    <h4>Install or update the helper</h4>
                                    <p>Download the latest helper, then open <strong>store-ops-print-helper-setup.cmd</strong> on this Windows computer. It replaces the installed helper and starts it automatically. When it finishes, press Recheck, then Test print.</p>
                                </div>
                            </div>
                            <div class="admin-scanner-health-actions">
                                <a class="admin-ghost-btn" href="<?php echo htmlspecialchars($rootPrefix . 'api/print-helper/', ENT_QUOTES, 'UTF-8'); ?>" data-print-helper-update download="store-ops-print-helper-setup.cmd">
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>
                                    Install / update helper
                                </a>
                                <button type="button" class="admin-ghost-btn" data-print-helper-check>
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>
                                    Recheck
                                </button>
                                <button type="button" class="admin-primary-btn" data-print-helper-test disabled>
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 14h10v7H7z"/></svg>
                                    Test print
                                </button>
                            </div>
                            <script src="<?php echo htmlspecialchars($rootPrefix . 'print-helper.js?v=' . urlencode($printHelperJsVersion ?: '1'), ENT_QUOTES, 'UTF-8'); ?>" defer></script>
                        </section>
    <?php
}

function jg_store_ops_shell_close(): void
{
    ?>
        </div>

        <div class="admin-modal-shell admin-store-settings-modal" data-store-settings-modal hidden>
            <div class="admin-modal-backdrop" data-close-store-settings></div>
            <section class="admin-modal-card admin-store-settings-card" data-store-settings-form role="dialog" aria-modal="true" aria-labelledby="store-settings-title">
                <aside class="admin-settings-sidebar">
                    <div class="admin-settings-brand">
                        <span class="admin-settings-brand-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24"><path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z"/><path d="M8 10.5h8M8 14h8"/></svg>
                        </span>
                        <span>
                            <strong>Store Ops</strong>
                            <small>Workstation settings</small>
                        </span>
                    </div>

                    <nav class="admin-settings-nav" aria-label="Settings sections">
                        <button type="button" class="admin-settings-tab is-active" data-settings-tab="scanner" aria-selected="true">
                            <span class="admin-settings-tab-icon" aria-hidden="true"><?php echo jg_store_ops_shell_svg('stock-adjust'); ?></span>
                            <span><strong>Scanner</strong><small>USB-COM setup</small></span>
                            <svg class="admin-settings-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
                        </button>
                        <?php jg_store_ops_print_helper_settings_tab(); ?>
                    </nav>

                    <div class="admin-settings-scanner-summary">
                        <i data-scanner-summary-dot aria-hidden="true"></i>
                        <span>
                            <strong>Scanner status</strong>
                            <small data-scanner-summary>No scanner selected</small>
                        </span>
                    </div>
                </aside>

                <main class="admin-settings-main">
                    <header class="admin-settings-header">
                        <div>
                            <span class="admin-settings-kicker">
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z"/></svg>
                                Store Ops Settings
                            </span>
                            <h3 id="store-settings-title" data-settings-title>Scanner setup</h3>
                            <p>Configure the scanner used by this Store Ops station.</p>
                        </div>
                        <div class="admin-settings-header-actions">
                            <button type="button" class="admin-settings-close" data-close-store-settings aria-label="Close settings" title="Close settings">
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
                            </button>
                        </div>
                    </header>

                    <p class="admin-form-error" data-store-settings-error hidden></p>

                    <div class="admin-settings-panels">
                        <section class="admin-settings-panel is-active" data-settings-panel="scanner">
                            <div class="admin-settings-section-head">
                                <span class="admin-settings-section-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 3v5M17 3v5M5 8h14v4a7 7 0 0 1-14 0zM12 19v2"/><path d="M9 5h6"/></svg></span>
                                <div>
                                    <h4>USB-COM scanner connection</h4>
                                    <p>Find the USB-COM scanner connected to this Store Ops station, then scan any barcode to pair it.</p>
                                </div>
                            </div>

                            <button type="button" class="admin-scanner-select" data-scanner-select>
                                <span class="admin-scanner-select-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m13 2-2 8h7l-7 12 2-8H6z"/></svg></span>
                                <span>
                                    <small>Selected scanner</small>
                                    <strong data-selected-scanner>No scanner selected</strong>
                                </span>
                                <span class="admin-scanner-select-action">Find Scanner</span>
                            </button>

                            <div class="admin-scanner-health-card" data-scanner-health>
                                <i aria-hidden="true"></i>
                                <div>
                                    <strong data-scanner-health-title>Scanner not checked</strong>
                                    <span data-scanner-health-detail>Click Find Scanner, then scan any barcode within 6 seconds to pair it. Test uses the same 6-second barcode window.</span>
                                </div>
                            </div>

                            <div class="admin-scanner-health-actions">
                                <button type="button" class="admin-ghost-btn" data-scanner-health-check>
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>
                                    Recheck
                                </button>
                                <button type="button" class="admin-primary-btn" data-scanner-test-scan>
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M7 12h10"/></svg>
                                    Test
                                </button>
                            </div>

                            <?php jg_store_ops_mobile_scanner_settings_section((string) ($GLOBALS['jg_store_ops_shell_root_prefix'] ?? '../')); ?>
                        </section>
                        <?php jg_store_ops_print_helper_settings_panel((string) ($GLOBALS['jg_store_ops_shell_root_prefix'] ?? '../')); ?>
                    </div>
                </main>
            </section>
        </div>

        <?php jg_store_ops_account_menu(jg_store_ops_shell_employee(), (string) ($GLOBALS['jg_store_ops_shell_root_prefix'] ?? '../')); ?>
    </div>
    <?php
}
