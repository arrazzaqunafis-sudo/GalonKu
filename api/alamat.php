<?php
require_once __DIR__ . '/../koneksi.php';
require_once __DIR__ . '/../helpers.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $userId = (int) ($_GET['user_id'] ?? 0);
        if ($userId <= 0) {
            json_response(['status' => 'error', 'message' => 'User ID tidak valid.'], 422);
            exit;
        }
        $stmt = $pdo->prepare("
            SELECT alamat_id, label_alamat, alamat_lengkap, latitude, longitude, is_utama
            FROM alamat
            WHERE user_id = ?
            ORDER BY is_utama DESC, alamat_id ASC
        ");
        $stmt->execute([$userId]);
        json_response(['status' => 'success', 'data' => $stmt->fetchAll()]);
        exit;
    }

    if ($method === 'POST') {
        $action = $_POST['action'] ?? 'save';
        $userId = post_int('user_id');
        if ($userId <= 0) {
            json_response(['status' => 'error', 'message' => 'User ID tidak valid.'], 422);
            exit;
        }

        if ($action === 'set_main') {
            $alamatId = post_int('alamat_id');
            $pdo->beginTransaction();
            $pdo->prepare("UPDATE alamat SET is_utama = 0 WHERE user_id = ?")->execute([$userId]);
            $pdo->prepare("UPDATE alamat SET is_utama = 1 WHERE alamat_id = ? AND user_id = ?")->execute([$alamatId, $userId]);
            $pdo->commit();
            json_response(['status' => 'success', 'message' => 'Alamat utama diperbarui.']);
            exit;
        }

        $label = trim($_POST['label_alamat'] ?? 'Rumah');
        $alamatLengkap = trim($_POST['alamat_lengkap'] ?? '');
        $lat = isset($_POST['latitude']) && is_numeric($_POST['latitude']) ? (float) $_POST['latitude'] : -6.9175;
        $lng = isset($_POST['longitude']) && is_numeric($_POST['longitude']) ? (float) $_POST['longitude'] : 107.6191;

        if ($alamatLengkap === '') {
            json_response(['status' => 'error', 'message' => 'Alamat lengkap wajib diisi.'], 422);
            exit;
        }

        $pdo->beginTransaction();
        $pdo->prepare("UPDATE alamat SET is_utama = 0 WHERE user_id = ?")->execute([$userId]);
        $stmt = $pdo->prepare("
            INSERT INTO alamat (user_id, label_alamat, alamat_lengkap, latitude, longitude, is_utama)
            VALUES (?, ?, ?, ?, ?, 1)
        ");
        $stmt->execute([$userId, $label ?: 'Rumah', $alamatLengkap, $lat, $lng]);
        $newId = (int) $pdo->lastInsertId();
        $pdo->commit();

        json_response([
            'status' => 'success',
            'message' => 'Alamat baru berhasil disimpan sebagai alamat utama.',
            'alamat_id' => $newId,
            'alamat_lengkap' => $alamatLengkap,
        ]);
        exit;
    }

    json_response(['status' => 'error', 'message' => 'Metode tidak didukung.'], 405);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    json_response(['status' => 'error', 'message' => $e->getMessage()], 500);
}
