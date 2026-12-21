<?php
declare(strict_types=1);

require __DIR__ . '/../src/database.php';
require __DIR__ . '/../src/shop.php';
require __DIR__ . '/../src/accounts.php';
require __DIR__ . '/../src/html.php';
require __DIR__ . '/../src/navigation.php';

function redirect(): never
{
    header('Location: /', true, 303);
    exit;
}

startShopSession();
$cart = $_SESSION['cart'] ?? [];

try {
    $db = connect();
    $account = signedInAccount($db);
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        verifyPostToken();

        try {
            $action = $_POST['action'] ?? '';
            if ($action === 'checkout') {
                if ($account === null) {
                    throw new CheckoutRejected('Bitte melde dich an, um zu bestellen.');
                }
                $order = checkout($db, $cart, (int) $account['id'], new PostgresInventory());
                $_SESSION['cart'] = [];
                $_SESSION['last_order'] = $order['id'];
                $_SESSION['flash'] = "Bestellung #{$order['id']} erfasst · " . euro($order['total']);
            } elseif ($action === 'quantity') {
                $id = filter_input(INPUT_POST, 'id', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
                $quantity = filter_input(INPUT_POST, 'quantity', FILTER_VALIDATE_INT, [
                    'options' => ['min_range' => 0, 'max_range' => MAX_QUANTITY],
                ]);
                if (!$id || $quantity === false || $quantity === null) {
                    throw new CheckoutRejected('Bitte gib eine Menge zwischen 0 und 20 ein.');
                }
                if ($quantity === 0) {
                    unset($cart[$id]);
                } else {
                    $check = $db->prepare('SELECT stock FROM products WHERE id = :id');
                    $check->execute(['id' => $id]);
                    if ((int) $check->fetchColumn() < $quantity) {
                        throw new CheckoutRejected('Diese Menge ist gerade nicht verfügbar.');
                    }
                    $cart[$id] = $quantity;
                }
                $_SESSION['cart'] = $cart;
                $_SESSION['flash'] = 'Warenkorb aktualisiert.';
            } else {
                http_response_code(400);
                exit('Unbekannte Aktion.');
            }
        } catch (CheckoutRejected $error) {
            $_SESSION['flash_error'] = $error->getMessage();
        }
        redirect();
    }
    $products = $db->query('SELECT id, name, notes, price_cents, stock FROM products ORDER BY id')
        ->fetchAll(PDO::FETCH_ASSOC);
} catch (PDOException $error) {
    error_log($error->getMessage());
    http_response_code(500);
    exit('Die Datenbank ist gerade nicht verfügbar.');
}

$notice = $_SESSION['flash'] ?? null;
$warning = $_SESSION['flash_error'] ?? null;
$lastOrder = $_SESSION['last_order'] ?? null;
unset($_SESSION['flash'], $_SESSION['flash_error'], $_SESSION['last_order']);
$total = 0;
?>
<!doctype html>
<html lang="de">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Dresden Bean Shop</title>
    <link rel="stylesheet" href="/style.css">
    <link rel="stylesheet" href="/storefront.css">
    <script type="module" src="/storefront.js"></script>
</head>
<body class="storefront">
<?php shopNavigation('shop', $account, array_sum($cart)); ?>
<?php require __DIR__ . '/../src/packaging.svg'; ?>
<header class="landscape">
    <?php require __DIR__ . '/../src/dresden.svg'; ?>
    <div class="wrap">
        <div class="intro">
            <h1>Dresden in<br><em>deiner Tasse<span>.</span></em></h1>
            <p>Von fruchtig bis schokoladig. Entdecke unsere<br class="wide-break"> Kaffeeröstungen aus Dresden.</p>
            <div class="hero-actions">
                <a class="primary" href="#roasts">Kaffee entdecken
                    <svg class="icon" aria-hidden="true"><use href="#arrow-down"/></svg>
                </a>
                <button class="outline" type="button" data-finder hidden>
                    <svg class="icon" aria-hidden="true"><use href="#spark"/></svg>Kaffeefinder
                </button>
            </div>
        </div>
    </div>
</header>
<main class="wrap">
    <div id="feedback">
        <?php if ($notice !== null): ?><p class="notice" role="status"><?= h($notice) ?></p><?php endif; ?>
        <?php if ($warning !== null): ?><p class="warning" role="alert"><?= h($warning) ?></p><?php endif; ?>
        <?php if ($lastOrder !== null): ?>
            <p><a href="/archive.php?order=<?= (int) $lastOrder ?>">Bestellung im Archiv ansehen</a></p>
        <?php endif; ?>
    </div>
    <div class="shelf-head" id="roasts">
        <h2>Unsere Röstungen</h2>
        <div class="shelf-tools" hidden>
            <button type="button" class="outline" aria-pressed="false" id="saved">
                <svg class="icon" aria-hidden="true"><use href="#heart"/></svg>Favoriten<span></span>
            </button>
            <label class="stock-toggle"><input type="checkbox" id="available">Auf Lager</label>
            <label class="sort">
                <svg class="icon" aria-hidden="true"><use href="#sort-icon"/></svg>
                <select id="sort" aria-label="Röstungen sortieren">
                    <option value="original">Sortieren</option>
                    <option value="low">Preis aufsteigend</option>
                    <option value="high">Preis absteigend</option>
                    <option value="name">Name A–Z</option>
                </select>
            </label>
        </div>
    </div>
    <div class="shelf">
        <?php foreach ($products as $product):
            $id = (int) $product['id'];
            $stock = (int) $product['stock'];
            $quantity = $cart[$id] ?? 0;
            $name = $product['name'];
            [$level, $notes] = array_pad(explode(' · ', $product['notes'], 2), 2, '');
            $roast = match ($name) {
                'Elbe Espresso' => 'elbe',
                'Neustadt Filter' => 'neustadt',
                'Plauen Blend' => 'plauen',
                default => 'house',
            };
        ?>
        <article class="coffee <?= $roast ?>" data-id="<?= $id ?>" data-key="<?= $roast ?>"
                 data-stock="<?= $stock ?>" data-price="<?= (int) $product['price_cents'] ?>">
            <div class="poster">
                <div class="pack" aria-hidden="true">
                    <svg viewBox="0 0 220 288"><use href="#bag"/></svg>
                    <div class="pack-label">
                        <span>Dresden Bean Shop</span>
                        <strong><?= h($name) ?></strong>
                        <svg viewBox="0 0 160 60"><use href="#<?= $roast ?>-print"/></svg>
                        <span>KAFFEE &nbsp; / &nbsp; 250 g</span>
                    </div>
                </div>
                <button type="button" class="inspect" aria-label="Details zu <?= h($name) ?>" hidden>
                    <svg class="icon" aria-hidden="true"><use href="#expand"/></svg>
                </button>
                <button type="button" class="save" aria-pressed="false" aria-label="<?= h($name) ?> als Favorit" hidden>
                    <svg class="icon" aria-hidden="true"><use href="#heart"/></svg>
                </button>
            </div>
            <div class="coffee-copy">
                <div class="coffee-heading"><h3><?= h($name) ?></h3>
                    <span class="price"><?= euro((int) $product['price_cents']) ?></span>
                </div>
                <p class="tasting"><?= h($notes ?: $level) ?></p>
                <div class="meta"><span><?= h($level) ?></span><span>250 g</span></div>
                <div class="purchase" data-quantity="<?= $quantity ?>">
                    <span class="stock"><?= $stock > 0 ? "{$stock} verfügbar" : 'Ausverkauft' ?></span>
                    <?php if ($stock > 0): ?>
                    <form method="post" class="buy">
                        <input type="hidden" name="csrf" value="<?= h($_SESSION['csrf']) ?>">
                        <input type="hidden" name="action" value="quantity">
                        <input type="hidden" name="id" value="<?= $id ?>">
                        <input aria-label="Menge für <?= h($name) ?>" name="quantity" type="number" min="1"
                               max="<?= min(MAX_QUANTITY, $stock) ?>" value="<?= min($stock, $quantity ?: 1) ?>" required>
                        <button><?= $quantity ? 'Menge speichern' : 'In den Warenkorb' ?></button>
                    </form>
                    <?php endif; ?>
                </div>
            </div>
        </article>
        <?php endforeach; ?>
    </div>
    <div class="empty-shelf" hidden>
        <p role="status"></p><button class="outline" type="button">Alle Röstungen zeigen</button>
    </div>
    <section class="cart" id="cart" data-count="<?= array_sum($cart) ?>">
        <h2 id="cart-title">Warenkorb</h2>
        <?php if ($cart === []): ?>
            <p>Dein Warenkorb ist leer.</p>
        <?php else: ?>
            <ul class="cart-list">
                <?php foreach ($products as $product):
                    $id = (int) $product['id'];
                    if (!isset($cart[$id])) { continue; }
                    $subtotal = $cart[$id] * (int) $product['price_cents'];
                    $total += $subtotal;
                ?>
                <li data-id="<?= $id ?>">
                    <span><?= $cart[$id] ?> × <?= h($product['name']) ?> <strong><?= euro($subtotal) ?></strong></span>
                    <form method="post">
                        <input type="hidden" name="csrf" value="<?= h($_SESSION['csrf']) ?>">
                        <input type="hidden" name="action" value="quantity">
                        <input type="hidden" name="id" value="<?= $id ?>">
                        <input type="hidden" name="quantity" value="0">
                        <button class="secondary" aria-label="<?= h($product['name']) ?> entfernen">Entfernen</button>
                    </form>
                </li>
                <?php endforeach; ?>
            </ul>
            <p class="total"><strong>Gesamt: <?= euro($total) ?></strong></p>
            <?php if ($account === null): ?>
                <a class="primary" href="/account.php#login">Zum Bestellen anmelden</a>
            <?php else: ?>
            <form method="post" class="checkout">
                <input type="hidden" name="csrf" value="<?= h($_SESSION['csrf']) ?>">
                <input type="hidden" name="action" value="checkout">
                <p>Bestellung für <strong><?= h($account['display_name']) ?></strong></p>
                <button>Demo-Bestellung abschließen</button>
            </form>
            <?php endif; ?>
        <?php endif; ?>
    </section>
</main>
<footer class="wrap shop-footer">Dresden Bean Shop · Demo ohne Bezahlung oder Versand
    <a href="#roasts">Zum Sortiment ↑</a>
</footer>
<dialog id="basket" aria-labelledby="cart-title">
    <button class="dismiss" aria-label="Warenkorb schließen" autofocus>×</button>
    <div class="cart-body"></div>
    <p class="message" role="status"></p>
    <button type="button" class="outline dismiss">Weiter einkaufen</button>
</dialog>
<dialog id="guide" aria-labelledby="guide-title">
    <button class="dismiss" aria-label="Schließen" autofocus>×</button>
    <div class="guide-body"></div>
</dialog>
<div id="toast" hidden><span role="status"></span> <a href="/#cart">Zum Warenkorb</a></div>
</body>
</html>
