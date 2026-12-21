<?php
declare(strict_types=1);

/** Render one consistent menu. Authorization stays in the destination pages. */
function shopNavigation(string $page, ?array $account, int $cartCount): void
{
    $staff = $account !== null && (int) $account['staff'] === 1;
    $links = [
        ['shop', '/', 'Shop'],
        ['cart', '/#cart', "Warenkorb ({$cartCount})"],
        ['archive', '/archive.php', $staff ? 'Bestellarchiv · Alle Bestellungen'
            : ($account === null ? 'Bestellarchiv' : 'Meine Bestellungen')],
    ];
    if ($account === null) {
        $links[] = ['login', '/account.php#login', 'Anmelden'];
        $links[] = ['register', '/account.php#register', 'Registrieren'];
    } else {
        $links[] = ['profile', '/account.php#profile', 'Meine Kundendaten'];
    }
    if ($staff) {
        array_unshift($links, ['dashboard', '/dashboard.php', 'Dashboard']);
        $links[] = ['customers', '/customers.php', 'Kundenverwaltung'];
        $links[] = ['inventory', '/inventory.php', 'Lager'];
        $links[] = ['team', '/team.php', 'Team'];
    }
    ?>
    <nav class="shop-nav" aria-label="Hauptnavigation">
        <div class="wrap nav-row">
            <a class="wordmark" href="/">
                <svg viewBox="0 0 42 42" width="40" height="40" fill="currentColor" aria-hidden="true">
                    <path d="M5 18C7 6 22 3 33 4c-9 9 2 21-14 30C7 41-4 30 5 18Z"/>
                    <path d="M11 33c3-10 14-13 13-22-5 9-16 10-13 22Z" fill="var(--vanilla)"/>
                    <path d="M27 33c5-9 3-14 11-20C44 26 38 34 27 33Z" fill="#d96435"/>
                </svg>
                Dresden Bean Shop
            </a>
            <div class="nav-links">
                <?php foreach ($links as [$key, $href, $label]): ?>
                    <a class="nav-button" href="<?= h($href) ?>"<?= $key === $page ? ' aria-current="page"' : '' ?>><?= h($label) ?></a>
                <?php endforeach; ?>
                <?php if ($account !== null): ?>
                    <form method="post" action="/account.php">
                        <input type="hidden" name="csrf" value="<?= h($_SESSION['csrf']) ?>">
                        <input type="hidden" name="action" value="logout">
                        <button class="nav-button" type="submit">Abmelden</button>
                    </form>
                <?php endif; ?>
            </div>
        </div>
    </nav>
    <?php
}
