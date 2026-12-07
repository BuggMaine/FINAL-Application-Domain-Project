<?php
// POST orders.php: complete an order. Nothing about the customer or the order is saved.
//
// The web page sends JSON: { "email": "...", "name": "...", "catalog": "KSU_Nov26", "note": "optional message to the shop (500 characters at most)",
//   "items": [ {"id": "SKU", "quantity": 1, "recurring": true, "catalog": "KSU_Oct26"} ] }
// ("catalog" on a line = that item came from another month's catalog; without it the item is checked against the top-level "catalog".)
// ("recurring": true on a line = also set aside every new issue of that item's series; the series is the catalog's Title Keyword.)
// 
// Titles and prices are looked up in the catalog .csv here, so the browser cannot change a price.
// Then two emails go out (the shop first, then the customer's copy) and a reference number is returned.
// Written to work on PHP 7.2 and newer.
$config = require __DIR__ . '/config.php';
require __DIR__ . '/lib.php';

const MAX_BODY_BYTES = 51200; // 50 KB: an order is tiny
const MAX_LINES = 100;
const MAX_QTY = 99;
const MAX_SERIES = 20; // recurring series in one order

dn_begin_post($config, 'Too many orders from this connection. Please wait a few minutes and try again.');

// ---------- Read and check the request ----------
$raw = file_get_contents('php://input', false, null, 0, MAX_BODY_BYTES + 1);
if ($raw === false || strlen($raw) > MAX_BODY_BYTES) {
    dn_fail(413, 'Request is too large');
}
$body = json_decode($raw, true);
if (!is_array($body)) {
    dn_fail(400, 'Request body is not valid JSON');
}

$email = isset($body['email']) && is_string($body['email']) ? strtolower(trim($body['email'])) : '';
// Spaces and , ; < > " ' ( ) are not allowed: mail software reads them as separators.
if (!preg_match('/^[^\s@,;<>"\'()]+@[^\s@,;<>"\'()]+\.[^\s@,;<>"\'()]+$/', $email) || strlen($email) > 150) {
    dn_fail(400, 'Enter a valid email address, like name@example.com');
}

$name = '';
if (isset($body['name']) && $body['name'] !== '' && $body['name'] !== null) {
    if (!is_string($body['name'])) {
        dn_fail(400, 'Name must be text');
    }
    $name = trim(preg_replace('/[\r\n\t]+/', ' ', $body['name']));
    if ((function_exists('mb_strlen') ? mb_strlen($name, 'UTF-8') : strlen($name)) > 100) {
        dn_fail(400, 'Name must be at most 100 characters');
    }
}

// Optional message from the customer to the shop (plain text, goes into both emails).
$note = '';
if (isset($body['note']) && $body['note'] !== '' && $body['note'] !== null) {
    if (!is_string($body['note'])) {
        dn_fail(400, 'Message must be text');
    }
    $note = preg_replace('/\r\n?/', "\n", $body['note']);
    $note = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/', '', $note); // no control characters
    $note = trim(preg_replace('/\n{3,}/', "\n\n", $note));
    if ((function_exists('mb_strlen') ? mb_strlen($note, 'UTF-8') : strlen($note)) > 500) {
        dn_fail(400, 'Message must be at most 500 characters');
    }
}

if (!isset($body['items']) || !is_array($body['items']) || count($body['items']) === 0) {
    dn_fail(400, 'Your cart is empty');
}
if (count($body['items']) > MAX_LINES) {
    dn_fail(400, 'An order can have at most ' . MAX_LINES . ' different items');
}

// Merge repeated SKUs, then check quantities.
$wanted = array();
$recurringIds = array();
$lineCatalog = array(); // item id => catalog name it came from ('' = the order's main catalog)
foreach ($body['items'] as $line) {
    if (!is_array($line) || !isset($line['id']) || !is_string($line['id']) || trim($line['id']) === '' || strlen($line['id']) > 40) {
        dn_fail(400, 'Every item needs an id');
    }
    if (!isset($line['quantity']) || !is_int($line['quantity']) || $line['quantity'] < 1) {
        dn_fail(400, 'Each quantity must be a whole number of 1 or more');
    }
    $id = trim($line['id']);
    $wanted[$id] = (isset($wanted[$id]) ? $wanted[$id] : 0) + $line['quantity'];
    if (isset($line['catalog']) && $line['catalog'] !== '' && $line['catalog'] !== null) {
        if (!is_string($line['catalog'])) {
            dn_fail(400, 'Unknown catalog.');
        }
        if (empty($lineCatalog[$id])) {
            $lineCatalog[$id] = $line['catalog'];
        }
    }
    if (isset($line['recurring']) && $line['recurring'] === true) {
        $recurringIds[$id] = true; // "also order every new issue of this series"
    }
}
foreach ($wanted as $id => $qty) {
    if ($qty > MAX_QTY) {
        dn_fail(400, 'You can order at most ' . MAX_QTY . ' of one item (' . $id . ')');
    }
}

// ---------- Look every item up in the catalog ----------
// Each item is checked against the catalog it came from (so an order can mix months); items without one use the order's catalog.
$catalogs = dn_list_catalogs($config['CATALOG_DIR']);
$requested = isset($body['catalog']) && is_string($body['catalog']) ? $body['catalog'] : '';
$mainName = $requested === '' ? ($catalogs ? $catalogs[0]['name'] : '') : $requested;
$loaded = array(); // catalog name => loaded catalog
function dn_catalog_by_name($name, $catalogs, $config, &$loaded)
{
    if (isset($loaded[$name])) {
        return $loaded[$name];
    }
    foreach ($catalogs as $c) {
        if ($c['name'] === $name) {
            $data = dn_load_catalog($c['file']);
            if ($data === null) {
                error_log('Dr No orders: could not read a catalog file');
                dn_fail(500, 'The catalog could not be read. Please try again later.');
            }
            return $loaded[$name] = $data;
        }
    }
    dn_fail(400, $name === '' ? 'No catalog is available right now.' : 'Unknown catalog.');
}
$entries = array(); // item id => catalog row
$missing = array();
foreach ($wanted as $id => $qty) {
    $cname = !empty($lineCatalog[$id]) ? $lineCatalog[$id] : $mainName;
    $data = dn_catalog_by_name($cname, $catalogs, $config, $loaded);
    if (!isset($data[(string)$id])) {
        $missing[] = (string)$id;
        continue;
    }
    $entries[(string)$id] = $data[(string)$id];
    $entries[(string)$id]['catalog'] = $cname;
}
if ($missing) {
    dn_fail(400, 'No longer in the catalog: ' . implode(', ', array_slice($missing, 0, 5)) . '. Remove ' . (count($missing) === 1 ? 'it' : 'them') . ' from your cart and try again.');
}

$items = array();
$cents = 0;
$catalogNames = array();
foreach ($wanted as $id => $qty) {
    $entry = $entries[(string)$id];
    $items[] = array('id' => (string)$id, 'title' => $entry['title'], 'quantity' => $qty, 'unit_price' => $entry['price'], 'catalog' => $entry['catalog']);
    $catalogNames[$entry['catalog']] = true;
    if ($entry['price'] !== null) {
        $cents += (int)round($entry['price'] * 100) * $qty;
    }
}
$total = $cents / 100;
$mixed = count($catalogNames) > 1; // the shop email then shows each item's catalog

// Recurring series: the series is the catalog's Title Keyword. One entry per series (the highest issue ordered).
$recurring = array();
foreach ($recurringIds as $id => $flag) {
    $entry = $entries[(string)$id];
    if ($entry['keyword'] === '' || $entry['issue'] < 1) {
        dn_fail(400, '"' . $entry['title'] . '" is not part of a numbered series, so it cannot be set up as a recurring order.');
    }
    $key = strtoupper($entry['keyword']);
    if (!isset($recurring[$key]) || $entry['issue'] > $recurring[$key]['last_issue']) {
        $recurring[$key] = array('series' => $entry['keyword'], 'last_issue' => $entry['issue'], 'sku' => (string)$id, 'title' => $entry['title']);
    }
}
if (count($recurring) > MAX_SERIES) {
    dn_fail(400, 'You can set up at most ' . MAX_SERIES . ' recurring series in one order.');
}
$recurring = array_values($recurring);

// e.g. DN-261106-7QK2. Only a label for the emails; it is not stored.
$chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I, easy to read over the phone
$suffix = '';
for ($i = 0; $i < 4; $i++) {
    $suffix .= $chars[random_int(0, strlen($chars) - 1)];
}
$reference = 'DN-' . date('ymd') . '-' . $suffix;
$when = date('F j, Y g:i A');
$shop = $config['SHOP_NAME'];

// ---------- Build the emails ----------
function dn_recurring_html($recurring)
{
    if (!$recurring) {
        return '';
    }
    $rows = '';
    foreach ($recurring as $r) {
        $rows .= '<li>' . dn_h($r['series']) . ': every new issue after #' . (int)$r['last_issue'] . ' <em>(ordered now: ' . dn_h($r['title']) . ' [' . dn_h($r['sku']) . '])</em></li>';
    }
    return '<p><strong>RECURRING ORDER: please add these series to this customer\'s recurring list:</strong></p><ul>' . $rows . '</ul>';
}
function dn_price_text($item)
{
    if ($item['unit_price'] === null) {
        return 'Price to be confirmed';
    }
    // The whole line (quantity x price), with the single price in brackets when there is more than one.
    $line = dn_money(round($item['unit_price'] * 100) * $item['quantity'] / 100);
    return $item['quantity'] > 1 ? $line . ' (' . dn_money($item['unit_price']) . ' each)' : $line;
}
function dn_items_table($items, $showCatalog = false)
{
    $rows = '';
    foreach ($items as $i) {
        $rows .= '<tr><td style="padding:4px 8px">' . dn_h($i['title']) . ($showCatalog ? ' <em>(' . dn_h($i['catalog']) . ')</em>' : '') . '</td><td style="padding:4px 8px;text-align:center">' . $i['quantity']
            . '</td><td style="padding:4px 8px">' . dn_h(dn_price_text($i)) . '</td><td style="padding:4px 8px">' . dn_h($i['id']) . '</td></tr>';
    }
    return '<table style="border-collapse:collapse" border="1"><tr><th style="padding:4px 8px">Item</th><th style="padding:4px 8px">Qty</th><th style="padding:4px 8px">Price</th><th style="padding:4px 8px">Order number</th></tr>' . $rows . '</table>';
}

$unpriced = array();
foreach ($items as $i) {
    if ($i['unit_price'] === null) {
        $unpriced[] = $i['title'];
    }
}
$unpricedNote = 'Some items do not have a price yet ("Price to be confirmed"). They are not included in the total above.';

// Email to the shop
$who = $name !== '' ? $name . ' <' . $email . '>' : $email;
// The shop's item list is always in the same order: order number (SKU), quantity, title, then the details.
// Buck's system imports the first two columns (order number and quantity); the rest identify possible problems.
// The text version is tab-separated, so it can also be pasted straight into a spreadsheet.
function dn_shop_cell($text)
{
    return trim(preg_replace('/\s+/', ' ', (string)$text));
}
function dn_shop_items_table($items, $showCatalog)
{
    $th = 'style="padding:4px 8px;text-align:left"';
    $td = 'style="padding:4px 8px"';
    $rows = '';
    foreach ($items as $i) {
        $rows .= '<tr><td ' . $td . '>' . dn_h($i['id']) . '</td><td style="padding:4px 8px;text-align:center">' . $i['quantity'] . '</td><td ' . $td . '>' . dn_h($i['title']) . '</td><td ' . $td . '>' . dn_h(dn_price_text($i)) . '</td>'
            . ($showCatalog ? '<td ' . $td . '>' . dn_h($i['catalog']) . '</td>' : '') . '</tr>';
    }
    return '<table style="border-collapse:collapse" border="1"><tr><th ' . $th . '>Order number</th><th ' . $th . '>Qty</th><th ' . $th . '>Title</th><th ' . $th . '>Price</th>'
        . ($showCatalog ? '<th ' . $th . '>Catalog</th>' : '') . '</tr>' . $rows . '</table>';
}
$shopText = "New online order $reference\nPlaced: $when\nCustomer: $who\n(Reply to this email to reach the customer.)\n\nItems (order number, quantity, title, price" . ($mixed ? ', catalog' : '') . "):\n";
$shopText .= "Order number\tQty\tTitle\tPrice" . ($mixed ? "\tCatalog" : '') . "\n";
foreach ($items as $i) {
    $shopText .= dn_shop_cell($i['id']) . "\t" . $i['quantity'] . "\t" . dn_shop_cell($i['title']) . "\t" . dn_shop_cell(dn_price_text($i)) . ($mixed ? "\t" . dn_shop_cell($i['catalog']) : '') . "\n";
}
$shopText .= "\nTotal of priced items: " . dn_money($total) . "\n";
if ($note !== '') {
    $shopText .= "\nMESSAGE FROM THE CUSTOMER:\n" . $note . "\n";
}
if ($unpriced) {
    $shopText .= "\nPRICE INQUIRY (PI) items - please email the price to the customer: " . implode('; ', $unpriced) . "\n";
}
if ($recurring) {
    $shopText .= "\n*** RECURRING ORDER: please add these series to this customer's recurring list ***\n";
    foreach ($recurring as $r) {
        $shopText .= '  - ' . $r['series'] . ': set aside every new issue after #' . $r['last_issue'] . ' (ordered now: ' . $r['title'] . ' [' . $r['sku'] . "])\n";
    }
}
$shopHtml = '<div style="font-family:Arial,sans-serif;font-size:14px"><p><strong>New online order ' . dn_h($reference) . '</strong><br>Placed: ' . dn_h($when)
    . '<br>Customer: ' . dn_h($who) . ' <em>(reply to this email to reach the customer)</em></p>' . dn_shop_items_table($items, $mixed)
    . '<p><strong>Total of priced items:</strong> ' . dn_money($total) . '</p>'
    . ($note !== '' ? '<p><strong>MESSAGE FROM THE CUSTOMER:</strong><br>' . nl2br(dn_h($note), false) . '</p>' : '')
    . ($unpriced ? '<p><strong>PI items - please email the price to the customer:</strong> ' . dn_h(implode('; ', $unpriced)) . '</p>' : '')
    . dn_recurring_html($recurring)
    . '</div>';
$shopSubject = 'New order ' . $reference . ($unpriced ? ' (has PI items)' : '') . ($recurring ? ' (RECURRING)' : '') . ($note !== '' ? ' (MESSAGE)' : '');

// Email to the customer
$greeting = $name !== '' ? "Hi $name," : 'Hi,';
$contact = "$shop will contact you by email about your order. We do not keep your email or your order on our server, so please keep this message.";
$custText = "$greeting\n\nThank you for your order with $shop.\n\nReference: $reference\nDate:      $when\n\nItems (order number in brackets):\n";
foreach ($items as $i) {
    $custText .= '  - ' . $i['quantity'] . ' x ' . $i['title'] . ' - ' . dn_price_text($i) . ' [' . $i['id'] . "]\n";
}
$custText .= "\nTotal of priced items: " . dn_money($total) . "\n" . ($unpriced ? "\n$unpricedNote\n" : '');
if ($note !== '') {
    $custText .= "\nYour message to the shop:\n" . $note . "\n";
}
$recurringNote = "$shop will set aside each new issue of these series for you, after the issue you ordered. To stop, use \"Recurring Series\" in the app, or reply to this email.";
if ($recurring) {
    $custText .= "\nYour recurring series:\n";
    foreach ($recurring as $r) {
        $custText .= '  - ' . $r['series'] . ', every new issue after #' . $r['last_issue'] . "\n";
    }
    $custText .= $recurringNote . "\n";
}
$custText .= "\n$contact\n\n$shop\n";
$custHtml = '<div style="font-family:Arial,sans-serif;font-size:14px"><p>' . dn_h($greeting) . '</p><p>Thank you for your order with ' . dn_h($shop) . '.</p>'
    . '<p><strong>Reference:</strong> ' . dn_h($reference) . '<br><strong>Date:</strong> ' . dn_h($when) . '</p>' . dn_items_table($items)
    . '<p><strong>Total of priced items:</strong> ' . dn_money($total) . '</p>' . ($unpriced ? '<p>' . dn_h($unpricedNote) . '</p>' : '')
    . ($note !== '' ? '<p><strong>Your message to the shop:</strong><br>' . nl2br(dn_h($note), false) . '</p>' : '')
    . ($recurring ? '<p><strong>Your recurring series:</strong></p><ul>' . implode('', array_map(function ($r) {
        return '<li>' . dn_h($r['series']) . ', every new issue after #' . (int)$r['last_issue'] . '</li>';
    }, $recurring)) . '</ul><p>' . dn_h($recurringNote) . '</p>' : '')
    . '<p>' . dn_h($contact) . '</p><p>' . dn_h($shop) . '</p></div>';
$custSubject = "Your $shop order $reference";

// ---------- Send ----------
// 1. The shop. If this fails the order would be lost, so tell the customer to retry.
if (!dn_send($config['STORE_EMAIL'], $shopSubject, $shopText, $shopHtml, $config['MAIL_FROM'], $email, $config['ENVELOPE_FROM'])) {
    error_log("Dr No order $reference: could not email the shop");
    dn_fail(502, 'We could not send your order to the shop. Nothing was ordered. Please try again in a few minutes.');
}
// 2. The customer's copy. The shop already has the order, so a failure here is not fatal.
$receiptSent = dn_send($email, $custSubject, $custText, $custHtml, $config['MAIL_FROM'], $config['STORE_EMAIL'], $config['ENVELOPE_FROM']); // replies go to the shop
if (!$receiptSent) {
    error_log("Dr No order $reference: shop was emailed, customer copy failed");
}

error_log('Dr No order ' . $reference . ': ' . count($items) . ' item(s), receipt ' . ($receiptSent ? 'sent' : 'NOT sent')); // no customer details are logged
dn_reply(201, array('reference' => $reference, 'receipt_sent' => (bool)$receiptSent, 'items' => $items, 'note_sent' => $note !== '', 'total' => $total, 'recurring' => array_map(function ($r) {
    return array('series' => $r['series'], 'last_issue' => $r['last_issue']);
}, $recurring)));
