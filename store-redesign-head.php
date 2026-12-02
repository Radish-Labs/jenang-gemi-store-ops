<?php
declare(strict_types=1);

// Store Ops 2.0 look: Geist type, the charcoal tokens and the per-area styles
// in redesign/, plus the language layer. Include it right after admin.css so
// these rules win over the older ones with the same specificity.
if (!function_exists('jg_store_ops_redesign_asset')) {
    function jg_store_ops_redesign_asset(string $file): string
    {
        $prefix = function_exists('jg_store_ops_public_root_prefix') ? jg_store_ops_public_root_prefix() : './';
        $mtime = @filemtime(__DIR__ . '/redesign/' . $file);

        return htmlspecialchars($prefix . 'redesign/' . $file . '?v=' . ($mtime ? (string) $mtime : '1'), ENT_QUOTES, 'UTF-8');
    }
}
?>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap">
<?php foreach (['base.css', 'shell.css', 'orders.css', 'fulfil.css', 'pages-a.css', 'pages-b.css', 'login.css', 'phone.css'] as $jgRedesignCss): ?>
<link rel="stylesheet" href="<?php echo jg_store_ops_redesign_asset($jgRedesignCss); ?>">
<?php endforeach; ?>
<script src="<?php echo jg_store_ops_redesign_asset('i18n-id.js'); ?>"></script>
<script src="<?php echo jg_store_ops_redesign_asset('i18n.js'); ?>"></script>
<script src="<?php echo jg_store_ops_redesign_asset('phone-camera.js'); ?>" defer></script>
<script src="<?php echo jg_store_ops_redesign_asset('lang-hint.js'); ?>" defer></script>
