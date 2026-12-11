<?php
require_once __DIR__ . '/../koneksi.php';
require_once __DIR__ . '/../helpers.php';

$pembeliId = (int) ($_GET['pembeli_id'] ?? $_POST['pembeli_id'] ?? 0);
$metode = $_GET['metode'] ?? 'single';

if ($pembeliId <= 0) {
    json_response(['status' => 'error', 'message' => 'ID pembeli tidak valid.'], 422);
    exit;
}

if ($metode === 'detail') {
    $transaksiId = (int) ($_GET['transaksi_id'] ?? 0);
    $stmt = $pdo->prepare("
        SELECT t.*, p.status_bayar, p.metode_bayar,
               a.label_alamat, a.alamat_lengkap,
               g.status_antar, g.kurir_id, g.jarak_km, g.foto_bukti_antar, g.waktu_update,
               k.nama AS nama_kurir, k.no_hp AS no_hp_kurir
        FROM transaksi t
        LEFT JOIN alamat a ON a.alamat_id = t.alamat_id
        LEFT JOIN pembayaran p ON p.transaksi_id = t.transaksi_id
        LEFT JOIN pengiriman g ON g.transaksi_id = t.transaksi_id
        LEFT JOIN users k ON k.user_id = g.kurir_id
        WHERE t.transaksi_id = ? AND t.pembeli_id = ?
    ");
    $stmt->execute([$transaksiId, $pembeliId]);
    $trx = $stmt->fetch();
    if (!$trx) {
        json_response(['status' => 'error', 'message' => 'Pesanan tidak ditemukan.'], 404);
        exit;
    }
    $detail = $pdo->prepare("
        SELECT d.*, pr.nama_produk, pr.kategori
        FROM detail_transaksi d
        JOIN produk_galon pr ON pr.produk_id = d.produk_id
        WHERE d.transaksi_id = ?
    ");
    $detail->execute([$transaksiId]);
    $trx['items'] = $detail->fetchAll();
    json_response(['status' => 'success', 'data' => $trx]);
    exit;
}

$stmt = $pdo->prepare("
    SELECT t.transaksi_id, t.total_harga, t.status_pesanan, t.created_at,
           p.status_bayar, p.metode_bayar,
           a.label_alamat, a.alamat_lengkap,
           g.status_antar, g.kurir_id, g.jarak_km, g.foto_bukti_antar, g.waktu_update,
           k.nama AS nama_kurir, k.no_hp AS no_hp_kurir,
           (SELECT GROUP_CONCAT(CONCAT(d.jumlah, 'x ', pr.nama_produk) SEPARATOR ', ')
            FROM detail_transaksi d
            JOIN produk_galon pr ON pr.produk_id = d.produk_id
            WHERE d.transaksi_id = t.transaksi_id) AS ringkasan_item,
           (SELECT l.status_laporan
            FROM laporan_komplain l
            WHERE l.transaksi_id = t.transaksi_id
            ORDER BY l.laporan_id DESC LIMIT 1) AS status_komplain
    FROM transaksi t
    LEFT JOIN alamat a ON a.alamat_id = t.alamat_id
    LEFT JOIN pembayaran p ON p.transaksi_id = t.transaksi_id
    LEFT JOIN pengiriman g ON g.transaksi_id = t.transaksi_id
    LEFT JOIN users k ON k.user_id = g.kurir_id
    WHERE t.pembeli_id = ?
    ORDER BY t.transaksi_id DESC
    LIMIT 30
");
$stmt->execute([$pembeliId]);
$orders = $stmt->fetchAll();

$poinStmt = $pdo->prepare("SELECT poin_loyalitas FROM users WHERE user_id = ? LIMIT 1");
$poinStmt->execute([$pembeliId]);
$poin = (int) ($poinStmt->fetchColumn() ?: 0);

json_response([
    'status' => 'success',
    'poin_loyalitas' => $poin,
    'data' => $orders,
]);
