<?php
// Settings for the Dr. No's order app (the PHP part). Edit this file on the server.
// Keep it in the same folder as orders.php (the catalog .csv files go in the Catalogs folder next to it).

date_default_timezone_set('America/New_York');

return array(
    // Where finished orders are emailed. While testing, use a throw-away test address.
    // orders.php refuses to run until this is changed from the placeholder.
    'STORE_EMAIL'  => getenv('DN_STORE_EMAIL') ?: 'PUT-A-TEST-EMAIL-HERE@example.com',

    // The "From" of both emails. Use an address on drnos.com, so mail servers do not mark it as spam.
    'MAIL_FROM'    => getenv('DN_MAIL_FROM') ?: 'Dr No Comics <orders@drnos.com>',
    'SHOP_NAME'    => 'Dr No Comics',

    // Folder that holds the catalog .csv files: the "Catalogs" folder inside this one.
    'CATALOG_DIR'  => getenv('DN_CATALOG_DIR') ?: __DIR__ . '/Catalogs',

    // Some hosts require the sender address to be passed to the mail program. Leave '' unless
    // the host's mail documentation asks for it, e.g. 'orders@drnos.com'.
    'ENVELOPE_FROM' => getenv('DN_ENVELOPE_FROM') ?: '',

    // Spam protection: at most this many orders per visitor in the time window (seconds).
    // Only a scrambled (hashed) visitor address and times are kept, for a few minutes, in the server's
    // temp folder. No email, name or order is ever stored. Set RATE_LIMIT_MAX to 0 to turn it off.
    'RATE_LIMIT_MAX'    => 10,
    'RATE_LIMIT_WINDOW' => 900,

    // Optional: lets you check that the host can send email. Set this to a long random word, open
    // mail-test.php?token=THAT-WORD once in a browser (one test email goes to STORE_EMAIL), then set it back to ''.
    // While it is '' (the default) mail-test.php does nothing.
    'MAIL_TEST_TOKEN' => getenv('DN_MAIL_TEST_TOKEN') ?: '',

    // Only needed when the web page is served from a different address than this script
    // (for example while developing on localhost:3000). Leave '' on the real website.
    'ALLOWED_ORIGIN' => getenv('DN_ALLOWED_ORIGIN') ?: '',
);
