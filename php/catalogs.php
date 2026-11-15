<?php
// GET catalogs.php  ->  { "latest": "KSU_Nov26", "catalogs": [ {"name": "KSU_Nov26"}, ... ] }
// Lists the catalog .csv files in this folder, newest first, so the website can open the newest one
// (or any of them by name). It reads file names only, never any customer data.
$config = require __DIR__ . '/config.php';
require __DIR__ . '/lib.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
if ($config['ALLOWED_ORIGIN'] !== '') {
    header('Access-Control-Allow-Origin: ' . $config['ALLOWED_ORIGIN']);
}

$list = array();
foreach (dn_list_catalogs($config['CATALOG_DIR']) as $c) {
    $list[] = array('name' => $c['name']);
}
echo json_encode(array('latest' => $list ? $list[0]['name'] : null, 'catalogs' => $list));
