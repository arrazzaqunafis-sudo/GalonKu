<?php
require_once __DIR__ . '/../koneksi.php';
require_once __DIR__ . '/../helpers.php';

try {
    $stmt = $pdo->query("
        SELECT promo_id, kode_promo, nama_promo, potongan_harga, min_poin_syarat, tanggal_berakhir
        FROM promo
        WHERE tanggal_berakhir >= CURDATE()
        ORDER BY potongan_harga DESC
    ");
    json_response(['status' => 'success', 'data' => $stmt->fetchAll()]);
} catch (Throwable $e) {
    json_response(['status' => 'error', 'message' => 'Promo gagal dimuat.'], 500);
}
