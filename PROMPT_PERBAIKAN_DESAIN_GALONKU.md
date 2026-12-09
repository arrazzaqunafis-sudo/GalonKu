# PROMPT PERBAIKAN DESAIN GALONKU
## Untuk Agent: antigrafity gemini hydrogen

### 1. Konteks Project
Saya punya project **GalonKu** — aplikasi pemesanan & pengiriman air galon multi-platform (metodologi Waterfall). Dokumentasi perancangan lengkap tersedia di file `Master_Perancangan_Lengkap_Aplikasi_GalonKu_Waterfall (1).docx` yang berada di root project.

Stack teknis:
- **Frontend PWA:** HTML5, CSS3, Vanilla JavaScript, Service Worker, Geolocation API, Google Sign-In
- **Backend:** PHP Native REST API + MySQL/MariaDB (PDO)
- **Android:** WebView (Kotlin) dengan 2 flavor: `customer` dan `courier`

Struktur folder project:
```
GalonKu/
├── api/                          (REST API pelanggan)
├── backend/galonku-api/api/      (REST API auth & kurir)
├── assets/                       (CSS/JS admin)
├── GalonKu_Mobile_Starter/
│   ├── pwa/customer/             (index.html, app.js, service-worker.js)
│   ├── pwa/courier/              (index.html, app.js, service-worker.js)
│   └── android/                  (MainActivity.kt, build.gradle.kts)
├── admin.php, index.php, koneksi.php, db.sql
├── README.md
├── BUKA_GALONKU.bat
└── Master_Perancangan_Lengkap_Aplikasi_GalonKu_Waterfall (1).docx
```

### 2. Tujuan Perbaikan Desain
Ubah desain UI/UX PWA Pelanggan dan Kurir agar cocok dengan **mockup desain baru** yang saya lampirkan sebagai gambar (file "Frame 7.png"). Sertakan gambar tersebut saat mengirim prompt ini ke agent.

Perbaikan mencakup:
- Palet warna, tipografi, radius border, shadow, spacing
- Layout layar: login, beranda, katalog, pelacakan pesanan, profil
- Bottom navigation bar, bottom sheet checkout, stepper lacak pesanan
- Konsistensi visual antara PWA customer dan courier
- Responsivitas mobile (viewport-fit=cover, safe-area inset)

### 3. File yang Perlu Diubah (Prioritas)
**PWA Customer:**
- `GalonKu_Mobile_Starter/pwa/customer/index.html` — CSS variables (`:root`), komponen layar, semua screen HTML
- `GalonKu_Mobile_Starter/pwa/customer/app.js` — logika interaksi (jika ada perubahan ID/elemen DOM)

**PWA Courier:**
- `GalonKu_Mobile_Starter/pwa/courier/index.html`
- `GalonKu_Mobile_Starter/pwa/courier/app.js`

**Admin (opsional, jika ada di mockup):**
- `assets/admin.css`, `assets/admin.js`, `admin.php`

### 4. Persyaratan Desain
- Terapkan palet warna dari mockup yang dilampirkan ke CSS `:root` dan semua elemen terkait
- Jangan merusak fungsionalitas: navigasi, event listener, dan integrasi API harus tetap berjalan
- Pertahankan semua fitur: login/register, katalog galon, checkout, upload foto galon bekas, pelacakan stepper, poin loyalitas, komplain
- Android WebView harus tetap menampilkan dengan benar (status bar warna, file chooser untuk foto, geolocation bridge)
- Bump Service Worker cache version jika ada perubahan aset statis

### 5. Output yang Diharapkan dari Agent
1. File-file yang sudah diubah dengan desain baru
2. Catatan perubahan per file (apa yang diubah)
3. Instruksi cara menjalankan ulang (`BUKA_GALONKU.bat`)
4. Catatan jika ada fitting yang perlu disesuaikan di `MainActivity.kt` atau `build.gradle.kts`

Sertakan gambar desain "Frame 7.png" saat mengirim prompt ini ke agent antigrafity gemini hydrogen.