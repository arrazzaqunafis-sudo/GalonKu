const API_BASE = '../../../api/';
const AUTH_API_BASE = '../../backend/galonku-api/api/';
const customerTokenKey = 'galonku_customer_token';
const customerUserKey = 'galonku_customer_user';
const themeKey = 'galonku_customer_theme';
const sheet = document.getElementById('sheet');
const backdrop = document.getElementById('backdrop');

let currentCustomer = null;
let catalogData = [];
let promoData = [];
let customerOrders = [];
let selectedOrderId = null;
let appliedPromo = null;
let registrationLocation = null;

const escapeHtml = (val) => String(val ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const rupiah = (n) => `Rp${Number(n || 0).toLocaleString('id-ID')}`;

// ===== TEMA TERANG / GELAP =====
function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  localStorage.setItem(themeKey, isDark ? 'dark' : 'light');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0C1828' : '#007C80');
  const moon = document.getElementById('theme-icon-moon');
  const sun = document.getElementById('theme-icon-sun');
  if (moon) moon.hidden = isDark;
  if (sun) sun.hidden = !isDark;
  const label = document.getElementById('profile-theme-label');
  if (label) label.textContent = isDark ? 'Tema: Mode Gelap (Aktif)' : 'Tema: Mode Terang (Aktif)';
}

applyTheme(localStorage.getItem(themeKey) || 'light');
document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  applyTheme(next);
});
document.getElementById('profile-theme-btn')?.addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  applyTheme(next);
});

// ===== TAMPILKAN APLIKASI PELANGGAN =====
function updatePointsDisplay(points) {
  const pts = Number(points ?? currentCustomer?.poin_loyalitas ?? 0);
  if (currentCustomer) currentCustomer.poin_loyalitas = pts;
  const homePts = document.getElementById('home-points');
  if (homePts) homePts.textContent = `${pts.toLocaleString('id-ID')} Poin Loyalitas`;
  const profPts = document.getElementById('profile-points');
  if (profPts) profPts.textContent = `★ ${pts.toLocaleString('id-ID')} Poin Member`;
}

function showCustomerApp(result) {
  currentCustomer = {
    ...result.user,
    alamat_id: result.alamat_id,
    alamat_lengkap: result.alamat_lengkap || ''
  };
  document.getElementById('auth-screen').hidden = true;
  document.getElementById('customer-app').hidden = false;
  document.getElementById('customer-nav').hidden = false;
  document.body.classList.remove('auth-required');

  const gpsStatus = document.getElementById('gps-status');
  if (gpsStatus) {
    gpsStatus.textContent = currentCustomer.alamat_lengkap || 'Alamat pengiriman belum tersedia';
  }
  const firstName = (currentCustomer.nama || '').trim().split(/\s+/)[0] || 'Pelanggan';
  const headerName = document.getElementById('header-customer-name');
  if (headerName) headerName.textContent = currentCustomer.nama || 'Beranda';
  const greetingName = document.getElementById('greeting-name');
  if (greetingName) greetingName.textContent = `Halo, ${firstName}! Mau pesan galon?`;

  const profileAvatar = document.getElementById('profile-avatar');
  if (profileAvatar) profileAvatar.textContent = (currentCustomer.nama || 'P').trim().charAt(0).toUpperCase();
  const profileName = document.getElementById('profile-name');
  if (profileName) profileName.textContent = currentCustomer.nama || 'Pelanggan GalonKu';
  const profileEmail = document.getElementById('profile-email');
  if (profileEmail) profileEmail.textContent = currentCustomer.email || '';

  const trackingAddress = document.getElementById('tracking-address');
  if (trackingAddress && currentCustomer.alamat_lengkap) trackingAddress.textContent = currentCustomer.alamat_lengkap;

  updatePointsDisplay(currentCustomer.poin_loyalitas || 0);
  findCouriers();
  loadCatalog();
  loadPromos();
  loadCustomerOrders(false);
}

// ===== GOOGLE SIGN-IN =====
async function completeGoogleLogin(idToken, extraData = {}) {
  const errorElement = document.getElementById('google-login-error');
  if (errorElement) errorElement.textContent = '';
  try {
    const phone = document.getElementById('register-phone')?.value.trim() || extraData.phone || '';
    const address = document.getElementById('register-address')?.value.trim() || extraData.address || 'Bandung, Jawa Barat';
    const password = extraData.password || document.getElementById('customer-login-password')?.value || document.getElementById('register-password')?.value || '';

    const response = await fetch(`${AUTH_API_BASE}auth/google.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id_token: idToken,
        role: 'masyarakat',
        no_hp: phone,
        password: password,
        alamat_lengkap: address,
        label_alamat: 'Rumah',
        latitude: registrationLocation?.latitude || -6.9175,
        longitude: registrationLocation?.longitude || 107.6191
      })
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Login Google tidak berhasil.');
    }
    localStorage.setItem(customerTokenKey, result.token);
    localStorage.setItem(customerUserKey, JSON.stringify(result));
    showCustomerApp(result);
    if (result.registered) {
      alert('Selamat datang! Akun pelanggan Anda berhasil didaftarkan dengan Google.');
    }
  } catch (error) {
    if (errorElement) errorElement.textContent = error.message;
  }
}

window.galonkuGoogleLoginSuccess = completeGoogleLogin;
window.galonkuGoogleLoginFailure = (message) => {
  const errorElement = document.getElementById('google-login-error');
  if (errorElement) errorElement.textContent = message;
};

function createSimulatedGoogleToken(email, name) {
  const header = btoa(JSON.stringify({ alg: 'simulated', typ: 'JWT' })).replace(/=/g, '');
  const now = Math.floor(Date.now() / 1000);
  const payloadData = {
    iss: 'galonku-simulated-google',
    sub: 'g_' + btoa(encodeURIComponent(email)).replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
    email: email.toLowerCase().trim(),
    email_verified: true,
    name: name.trim() || email.split('@')[0],
    iat: now,
    exp: now + 3600
  };
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify(payloadData)))).replace(/=/g, '');
  const sig = btoa('simulated_signature').replace(/=/g, '');
  return `${header}.${payload}.${sig}`;
}

async function setupGoogleSignIn() {
  const googleBtn = document.getElementById('google-btn');
  const modalGoogle = document.getElementById('modal-google');
  const modalGoogleEmail = document.getElementById('modal-google-email');
  const modalGooglePassword = document.getElementById('modal-google-password');
  const modalGoogleCancel = document.getElementById('modal-google-cancel');
  const modalGoogleSubmit = document.getElementById('modal-google-submit');
  const browserButton = document.getElementById('google-signin-button');

  const openGoogleModal = () => {
    if (!modalGoogle) return;
    const isRegister = document.querySelector('[data-customer-auth="register"]')?.classList.contains('active');
    const emailInput = isRegister ? document.getElementById('register-email')?.value : document.getElementById('customer-login-identity')?.value;
    const passwordInput = isRegister ? document.getElementById('register-password')?.value : document.getElementById('customer-login-password')?.value;
    if (modalGoogleEmail && emailInput && emailInput.includes('@')) modalGoogleEmail.value = emailInput;
    if (modalGooglePassword) modalGooglePassword.value = passwordInput || '';
    modalGoogle.hidden = false;
    modalGoogleEmail?.focus();
  };

  const closeGoogleModal = () => {
    if (modalGoogle) modalGoogle.hidden = true;
  };

  modalGoogleCancel?.addEventListener('click', closeGoogleModal);
  modalGoogle?.addEventListener('click', (e) => {
    if (e.target === modalGoogle) closeGoogleModal();
  });

  modalGoogleSubmit?.addEventListener('click', () => {
    const email = modalGoogleEmail?.value.trim();
    const password = modalGooglePassword?.value || '';
    const name = document.getElementById('register-name')?.value.trim() || '';
    if (!email || !email.includes('@')) {
      alert('Masukkan email Google yang valid.');
      modalGoogleEmail?.focus();
      return;
    }
    if (password && password.length < 6) {
      alert('Sandi minimal 6 karakter.');
      modalGooglePassword?.focus();
      return;
    }
    closeGoogleModal();
    const simulatedToken = createSimulatedGoogleToken(email, name);
    completeGoogleLogin(simulatedToken, {
      phone: document.getElementById('register-phone')?.value.trim() || '',
      address: document.getElementById('register-address')?.value.trim() || 'Bandung, Jawa Barat',
      password
    });
  });

  modalGoogleEmail?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); modalGoogleSubmit?.click(); }
  });
  modalGooglePassword?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); modalGoogleSubmit?.click(); }
  });

  if (googleBtn) {
    googleBtn.addEventListener('click', () => {
      if (window.GalonKuNativeAuth) {
        window.GalonKuNativeAuth.signIn();
        return;
      }
      const isLocalhost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
      if (!isLocalhost && window.google?.accounts?.id) {
        try {
          window.google.accounts.id.prompt((notification) => {
            if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
              openGoogleModal();
            }
          });
          return;
        } catch (_) {}
      }
      openGoogleModal();
    });
  }

  try {
    const response = await fetch(`${AUTH_API_BASE}auth/google-config.php`);
    const config = await response.json();
    if (response.ok && config.client_id) {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => {
        try {
          window.google.accounts.id.initialize({
            client_id: config.client_id,
            callback: ({ credential }) => completeGoogleLogin(credential)
          });
          if (browserButton) {
            window.google.accounts.id.renderButton(browserButton, {
              theme: 'outline',
              size: 'large',
              text: 'continue_with',
              width: 280
            });
          }
        } catch (e) {
          console.warn('Google Identity initialization notice:', e);
        }
      };
      document.head.appendChild(script);
    }
  } catch (err) {
    console.warn('Google config load notice:', err);
  }
}

setupGoogleSignIn();

// ===== AUTH TABS & FORMS =====
document.querySelectorAll('[data-customer-auth]').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-customer-auth]').forEach((tab) => tab.classList.remove('active'));
    button.classList.add('active');
    const isRegister = button.dataset.customerAuth === 'register';
    const loginForm = document.getElementById('customer-login-form');
    const registerForm = document.getElementById('customer-register-form');
    if (loginForm) loginForm.hidden = isRegister;
    if (registerForm) registerForm.hidden = !isRegister;
    const desc = document.getElementById('customer-auth-description');
    if (desc) desc.textContent = isRegister
      ? 'Daftar akun baru untuk memesan air galon segar langsung ke rumah Anda.'
      : 'Air minum segar diantar cepat langsung dari depot terdekat ke rumah Anda.';
    const label = document.getElementById('google-btn-label');
    if (label) label.textContent = isRegister ? 'Daftar dengan Google' : 'Masuk dengan Google';
    const modalSubtitle = document.getElementById('modal-google-subtitle');
    if (modalSubtitle) modalSubtitle.textContent = isRegister ? 'Daftarkan akun pelanggan dengan Akun Google' : 'Masuk ke GalonKu dengan Akun Google';
  });
});

document.getElementById('customer-login-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const errorElement = document.getElementById('google-login-error');
  if (errorElement) errorElement.textContent = '';
  try {
    const response = await fetch(`${AUTH_API_BASE}auth/login.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identity: document.getElementById('customer-login-identity').value.trim(),
        password: document.getElementById('customer-login-password').value
      })
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Login tidak berhasil.');
    if (result.user.role !== 'masyarakat') throw new Error('Akun ini bukan akun pelanggan.');
    localStorage.setItem(customerTokenKey, result.token);
    localStorage.setItem(customerUserKey, JSON.stringify(result));
    showCustomerApp(result);
  } catch (error) {
    if (errorElement) errorElement.textContent = error.message;
  }
});

document.getElementById('customer-register-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const errorElement = document.getElementById('google-login-error');
  if (errorElement) errorElement.textContent = '';
  try {
    const address = document.getElementById('register-address')?.value.trim() || 'Bandung, Jawa Barat';
    const response = await fetch(`${AUTH_API_BASE}auth/register.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nama: document.getElementById('register-name').value.trim(),
        email: document.getElementById('register-email').value.trim(),
        no_hp: document.getElementById('register-phone').value.trim(),
        password: document.getElementById('register-password').value,
        alamat_lengkap: address,
        role: 'masyarakat',
        latitude: registrationLocation?.latitude || -6.9175,
        longitude: registrationLocation?.longitude || 107.6191
      })
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Pendaftaran tidak berhasil.');
    localStorage.setItem(customerTokenKey, result.token || ('registered-' + Date.now()));
    localStorage.setItem(customerUserKey, JSON.stringify(result));
    showCustomerApp(result);
    alert('Akun pelanggan berhasil didaftarkan. Selamat datang!');
  } catch (error) {
    if (errorElement) errorElement.textContent = error.message;
  }
});

// ===== CHECKOUT BOTTOM SHEET =====
let selectedProduct = 1;
const fallbackProducts = {
  1: { produk_id: 1, nama_produk: 'Isi Ulang 19 Liter', kategori: 'isi_ulang', harga: 15000, stok_isi: 100 },
  2: { produk_id: 2, nama_produk: 'Galon Baru 19 Liter', kategori: 'galon_baru', harga: 80000, stok_isi: 50 },
  3: { produk_id: 3, nama_produk: 'Tukar Galon Bekas', kategori: 'galon_bekas', harga: 25000, stok_isi: 0 }
};

function getProductById(id) {
  const pid = Number(id);
  return catalogData.find((p) => Number(p.produk_id) === pid) || fallbackProducts[pid] || fallbackProducts[1];
}

function updateCheckoutSummary() {
  const prod = getProductById(selectedProduct);
  const qty = Math.max(1, Number(document.getElementById('jumlah').value) || 1);
  const subtotal = Number(prod.harga) * qty;
  const discount = appliedPromo ? Number(appliedPromo.potongan_harga || 0) : 0;
  const total = Math.max(0, subtotal - discount);

  document.getElementById('summary-subtotal').textContent = rupiah(subtotal);
  document.getElementById('summary-discount').textContent = discount > 0 ? `-${rupiah(discount)} (${appliedPromo.kode_promo})` : '-Rp0';
  document.getElementById('summary-total').textContent = rupiah(total);
}

function openSheet(productId = 1) {
  const prod = getProductById(productId);
  selectedProduct = Number(prod.produk_id);
  document.getElementById('produk').value = String(selectedProduct);
  document.getElementById('sheet-product-name').textContent = prod.nama_produk;
  document.getElementById('sheet-product-price').textContent = rupiah(prod.harga);
  document.getElementById('sheet-title').textContent = prod.kategori === 'galon_bekas' ? 'Jual / Tukar Galon' : 'Pesan Galon';
  document.getElementById('photo-label').classList.toggle('hidden', prod.kategori !== 'galon_bekas');
  document.getElementById('jumlah').value = '1';
  document.getElementById('result').textContent = '';
  const photoInput = document.getElementById('photo');
  const photoPreview = document.getElementById('photo-preview');
  if (photoInput) photoInput.value = '';
  if (photoPreview) { photoPreview.src = ''; photoPreview.hidden = true; }
  appliedPromo = null;
  const promoInput = document.getElementById('promo-code-input');
  if (promoInput) promoInput.value = '';
  renderCheckoutPromoChips();
  updateCheckoutSummary();

  sheet.classList.add('open');
  backdrop.classList.add('open');
  document.body.classList.add('sheet-open');
  sheet.setAttribute('aria-hidden', 'false');
}

function closeSheet() {
  sheet.classList.remove('open');
  backdrop.classList.remove('open');
  document.body.classList.remove('sheet-open');
  sheet.setAttribute('aria-hidden', 'true');
}

document.querySelectorAll('.service-btn[data-product]').forEach((element) => {
  element.addEventListener('click', () => openSheet(element.dataset.product));
});
document.getElementById('order-now')?.addEventListener('click', () => openSheet(1));
document.getElementById('nav-order')?.addEventListener('click', () => openSheet(1));
document.getElementById('close-sheet')?.addEventListener('click', closeSheet);
backdrop?.addEventListener('click', closeSheet);

document.getElementById('minus')?.addEventListener('click', () => {
  const input = document.getElementById('jumlah');
  input.value = String(Math.max(1, Number(input.value) - 1));
  updateCheckoutSummary();
});
document.getElementById('plus')?.addEventListener('click', () => {
  const input = document.getElementById('jumlah');
  input.value = String(Number(input.value) + 1);
  updateCheckoutSummary();
});
document.getElementById('jumlah')?.addEventListener('input', updateCheckoutSummary);

document.getElementById('photo')?.addEventListener('change', (event) => {
  const file = event.target.files?.[0];
  const preview = document.getElementById('photo-preview');
  if (file && preview) {
    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
  }
});

// ===== PROMO & LOYALITAS =====
async function loadPromos() {
  try {
    const res = await fetch(`${API_BASE}promo.php`);
    const result = await res.json();
    if (result.status === 'success') {
      promoData = result.data || [];
      renderCheckoutPromoChips();
    }
  } catch (err) {
    console.warn('Promo gagal dimuat:', err);
  }
}

function renderCheckoutPromoChips() {
  const box = document.getElementById('checkout-promo-chips');
  if (!box) return;
  if (!promoData.length) {
    box.innerHTML = '';
    return;
  }
  box.innerHTML = promoData.map((p) => `
    <button type="button" class="promo-chip" data-kode="${escapeHtml(p.kode_promo)}">
      ${escapeHtml(p.kode_promo)} (-${rupiah(p.potongan_harga)})
    </button>
  `).join('');
  box.querySelectorAll('.promo-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.getElementById('promo-code-input').value = chip.dataset.kode;
      applyPromoCode(chip.dataset.kode);
    });
  });
}

function applyPromoCode(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  const resEl = document.getElementById('result');
  if (!code) {
    appliedPromo = null;
    updateCheckoutSummary();
    return;
  }
  const found = promoData.find((p) => String(p.kode_promo).toUpperCase() === code);
  if (!found) {
    appliedPromo = null;
    if (resEl) resEl.textContent = `Kode promo "${code}" tidak ditemukan atau sudah berakhir.`;
    updateCheckoutSummary();
    return;
  }
  const userPoints = Number(currentCustomer?.poin_loyalitas || 0);
  if (userPoints < Number(found.min_poin_syarat || 0)) {
    appliedPromo = null;
    if (resEl) resEl.textContent = `Promo ${found.kode_promo} butuh minimal ${found.min_poin_syarat} poin (Poin Anda: ${userPoints}).`;
    updateCheckoutSummary();
    return;
  }
  if (resEl) resEl.textContent = '';
  appliedPromo = found;
  updateCheckoutSummary();
}

document.getElementById('apply-promo-btn')?.addEventListener('click', () => {
  applyPromoCode(document.getElementById('promo-code-input')?.value);
});

function openPromoModal() {
  const modal = document.getElementById('modal-promo-list');
  const container = document.getElementById('promo-modal-items');
  if (!modal || !container) return;
  const pts = Number(currentCustomer?.poin_loyalitas || 0);
  container.innerHTML = promoData.length ? promoData.map((p) => {
    const eligible = pts >= Number(p.min_poin_syarat || 0);
    return `
      <div class="address-item" style="flex-direction:column;align-items:stretch;gap:6px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="color:var(--primary)">${escapeHtml(p.kode_promo)}</strong>
          <span class="status-pill teal">Potongan ${rupiah(p.potongan_harga)}</span>
        </div>
        <div style="font-size:12.5px;font-weight:700;">${escapeHtml(p.nama_promo)}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--muted);">
          <span>Syarat: Min. ${p.min_poin_syarat} Poin · s/d ${escapeHtml(p.tanggal_berakhir)}</span>
          <button type="button" class="btn-mini" ${eligible ? '' : 'disabled'} data-use-promo="${escapeHtml(p.kode_promo)}">
            ${eligible ? 'Pakai' : 'Poin Kurang'}
          </button>
        </div>
      </div>`;
  }).join('') : '<p style="text-align:center;color:var(--muted);padding:14px 0;">Belum ada promo aktif saat ini.</p>';

  container.querySelectorAll('[data-use-promo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      modal.hidden = true;
      openSheet(selectedProduct || 1);
      document.getElementById('promo-code-input').value = btn.dataset.usePromo;
      applyPromoCode(btn.dataset.usePromo);
    });
  });
  modal.hidden = false;
}

document.getElementById('open-promo-btn')?.addEventListener('click', openPromoModal);
document.getElementById('profile-promo-btn')?.addEventListener('click', openPromoModal);
document.getElementById('close-promo-modal')?.addEventListener('click', () => {
  document.getElementById('modal-promo-list').hidden = true;
});

// ===== DETEKSI GPS & KURIR TERDEKAT =====
async function fetchNearbyCouriers(lat, lng, gpsLabel) {
  const gpsStatus = document.getElementById('gps-status');
  const badge = document.getElementById('map-courier-badge');
  const homeList = document.getElementById('home-couriers-list');
  const sheetList = document.getElementById('couriers');
  if (gpsStatus && gpsLabel) gpsStatus.textContent = gpsLabel;

  try {
    const response = await fetch(`${API_BASE}cari_kurir.php?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`);
    const result = await response.json();
    const list = result.data || [];

    if (badge) {
      badge.textContent = list.length ? `● ${list.length} Kurir Aktif` : '● Tidak ada kurir';
      badge.style.color = list.length ? 'var(--green)' : 'var(--muted)';
    }

    const html = list.length ? list.map((courier) => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-top:1px solid var(--line)">
        <div>
          <strong style="display:block;font-size:12.5px;color:var(--ink)">${escapeHtml(courier.nama)}</strong>
          <small style="color:var(--muted);font-size:11px">Online · ${Number(courier.jarak_km).toFixed(2)} km dari lokasi Anda</small>
        </div>
        <span style="background:var(--primary-soft);color:var(--primary);padding:4px 9px;border-radius:8px;font-size:11px;font-weight:800">${Number(courier.jarak_km).toFixed(1)} km</span>
      </div>`).join('')
      : '<div style="padding-top:8px;border-top:1px solid var(--line);color:var(--muted)">Belum ada tukang galon online dalam radius 5 km.</div>';

    if (homeList) homeList.innerHTML = html;
    if (sheetList) sheetList.innerHTML = html;
  } catch (err) {
    if (badge) badge.textContent = '● Gagal memuat';
    if (homeList) homeList.textContent = 'Gagal memeriksa kurir terdekat.';
  }
}

async function findCouriers() {
  const gpsStatus = document.getElementById('gps-status');
  const badge = document.getElementById('map-courier-badge');
  if (badge) badge.textContent = '● Mencari GPS...';

  if (!navigator.geolocation) {
    await fetchNearbyCouriers(-6.9175, 107.6191, currentCustomer?.alamat_lengkap || 'Area Bandung (default)');
    return;
  }
  if (gpsStatus) gpsStatus.textContent = 'Mencari titik GPS Anda...';
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    registrationLocation = { latitude: coords.latitude, longitude: coords.longitude };
    const label = currentCustomer?.alamat_lengkap
      ? `${currentCustomer.alamat_lengkap} (${coords.latitude.toFixed(3)}, ${coords.longitude.toFixed(3)})`
      : `GPS Aktif (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)})`;
    await fetchNearbyCouriers(coords.latitude, coords.longitude, label);
  }, async () => {
    await fetchNearbyCouriers(-6.9175, 107.6191, currentCustomer?.alamat_lengkap || 'Area Bandung (GPS belum diizinkan)');
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 });
}

document.getElementById('locate')?.addEventListener('click', findCouriers);
document.getElementById('home-find-courier')?.addEventListener('click', findCouriers);
document.getElementById('search-courier')?.addEventListener('click', findCouriers);

// ===== KATALOG GALON =====
function productCardMarkup(product, isHome = false) {
  const badgeMap = { isi_ulang: 'Terlaris', galon_baru: 'Baru', galon_bekas: 'Tukar' };
  const catName = { isi_ulang: 'Isi Ulang', galon_baru: 'Galon Baru', galon_bekas: 'Galon Bekas' };
  const colorMap = { isi_ulang: '#007C80', galon_baru: '#D97706', galon_bekas: '#0D9488' };
  const fillMap = { isi_ulang: '#DCF4F0', galon_baru: '#FEF3C7', galon_bekas: '#DCF4F0' };
  const stroke = colorMap[product.kategori] || '#007C80';
  const fill = fillMap[product.kategori] || '#DCF4F0';
  const isWide = isHome && product.kategori === 'galon_bekas';
  const stockInfo = product.kategori === 'galon_bekas'
    ? 'Wajib foto kondisi galon'
    : `Stok siap: ${Number(product.stok_isi || 0)} galon`;

  return `
    <div class="product${isWide ? ' wide' : ''}" data-product="${product.produk_id}" data-cat="${escapeHtml(product.kategori)}">
      <div class="product-art">
        <span class="product-badge" style="color:${stroke}">${badgeMap[product.kategori] || 'Galon'}</span>
        <svg width="46" height="66" viewBox="0 0 56 76" fill="none">
          <rect x="20" y="3" width="16" height="7" rx="2.5" fill="${stroke}"/>
          <path d="M18 10h20l6 10v44a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6V20l6-10z" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/>
          <path d="M13 36c5-2 10 2 15 0s10-2 15 0v28a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5V36z" fill="${stroke}" fill-opacity="0.24"/>
        </svg>
      </div>
      <div class="product-info">
        <small>${catName[product.kategori] || escapeHtml(product.kategori)}</small>
        <h3>${escapeHtml(product.nama_produk)}</h3>
        <span class="product-stock">${stockInfo}</span>
        <strong>${rupiah(product.harga)}</strong>
        <button class="add" data-product="${product.produk_id}" type="button">+ Tambah</button>
      </div>
    </div>`;
}

function bindProductCardClicks(container) {
  container?.querySelectorAll('.product').forEach((card) => {
    card.addEventListener('click', (e) => {
      e.stopPropagation();
      openSheet(card.dataset.product);
    });
  });
}

function renderCatalogGrids() {
  const homeGrid = document.getElementById('home-product-grid');
  const catalogGrid = document.getElementById('catalog-grid');
  const list = catalogData.length ? catalogData : Object.values(fallbackProducts);

  if (homeGrid) {
    homeGrid.innerHTML = list.slice(0, 3).map((p) => productCardMarkup(p, true)).join('');
    bindProductCardClicks(homeGrid);
  }
  if (catalogGrid) {
    const activeCat = document.querySelector('.category-chip.active')?.dataset.category || 'all';
    const q = (document.getElementById('search-input')?.value || '').toLowerCase().trim();
    const filtered = list.filter((p) => {
      const matchCat = activeCat === 'all' || p.kategori === activeCat;
      const matchQuery = !q || p.nama_produk.toLowerCase().includes(q) || (p.deskripsi || '').toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
    catalogGrid.innerHTML = filtered.length
      ? filtered.map((p) => productCardMarkup(p, false)).join('')
      : '<div style="grid-column:span 2;text-align:center;color:var(--muted);padding:24px 0;">Produk tidak ditemukan.</div>';
    bindProductCardClicks(catalogGrid);
  }
}

async function loadCatalog() {
  try {
    const response = await fetch(`${API_BASE}catalog.php`);
    const result = await response.json();
    if (result.status === 'success' && Array.isArray(result.data)) {
      catalogData = result.data;
    }
  } catch (error) {
    console.warn('Katalog tidak dapat dimuat.', error);
  }
  renderCatalogGrids();
}

// ===== CHECKOUT SUBMIT =====
document.getElementById('checkout')?.addEventListener('click', async () => {
  const btn = document.getElementById('checkout');
  const resEl = document.getElementById('result');
  resEl.textContent = '';

  const productId = Number(document.getElementById('produk').value);
  const prod = getProductById(productId);
  const jumlah = Math.max(1, Number(document.getElementById('jumlah').value) || 1);
  const metode = document.getElementById('metode').value;
  const promoCode = (appliedPromo?.kode_promo || document.getElementById('promo-code-input')?.value || '').trim().toUpperCase();
  let photoPath = null;

  if (!currentCustomer?.user_id || !currentCustomer.alamat_id) {
    resEl.textContent = 'Akun belum memiliki alamat pengiriman. Buka Profil > Daftar Alamat untuk menyimpan alamat.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'MEMPROSES...';
  try {
    if (prod.kategori === 'galon_bekas') {
      const photo = document.getElementById('photo').files[0];
      if (!photo) {
        throw new Error('Foto kondisi galon bekas wajib diunggah.');
      }
      const upload = new FormData();
      upload.set('foto_galon_bekas', photo);
      const uploadResponse = await fetch(`${API_BASE}upload_galon_bekas.php`, { method: 'POST', body: upload });
      const uploadResult = await uploadResponse.json();
      if (!uploadResponse.ok || uploadResult.status !== 'success') {
        throw new Error(uploadResult.message || 'Gagal mengunggah foto galon bekas.');
      }
      photoPath = uploadResult.path;
    }

    const form = new FormData();
    form.set('pembeli_id', String(currentCustomer.user_id));
    form.set('alamat_id', String(currentCustomer.alamat_id));
    form.set('metode_bayar', metode);
    if (promoCode) form.set('kode_promo', promoCode);
    form.set('items', JSON.stringify([{ produk_id: productId, jumlah, foto_galon_bekas: photoPath }]));

    const response = await fetch(`${API_BASE}checkout.php`, { method: 'POST', body: form });
    const result = await response.json();
    if (!response.ok || result.status !== 'success') {
      throw new Error(result.message || 'Pesanan gagal diproses.');
    }

    closeSheet();
    selectedOrderId = result.transaksi_id;

    // Tampilkan modal konfirmasi berhasil ala mockup
    const metodeLabel = { tunai: 'COD / Tunai', qris: 'QRIS Instan', transfer: 'Transfer Bank' };
    document.getElementById('success-order-id').textContent = `#${result.transaksi_id}`;
    document.getElementById('success-order-method').textContent = metodeLabel[metode] || metode;
    document.getElementById('success-order-total').textContent = rupiah(result.total_harga);
    document.getElementById('success-order-subtitle').textContent = metode === 'tunai'
      ? 'Kurir terdekat akan segera menuju lokasi Anda. Siapkan uang pas saat serah terima.'
      : `Silakan selesaikan pembayaran ${metodeLabel[metode]}. Kurir sedang disiapkan.`;
    document.getElementById('modal-order-success').hidden = false;

    await loadCatalog();
    await loadCustomerOrders(false);
  } catch (err) {
    resEl.textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'PESAN SEKARANG';
  }
});

document.getElementById('success-close-btn')?.addEventListener('click', () => {
  document.getElementById('modal-order-success').hidden = true;
});
document.getElementById('success-track-btn')?.addEventListener('click', () => {
  document.getElementById('modal-order-success').hidden = true;
  document.getElementById('nav-orders')?.click();
});

// ===== PELACAKAN & RIWAYAT PESANAN + KOMPLAIN SLA 24 JAM =====
function applyTrackingOrder(order) {
  if (!order) return;
  selectedOrderId = order.transaksi_id;

  const codeEl = document.getElementById('tracking-order-code');
  if (codeEl) codeEl.textContent = `#${order.transaksi_id}`;
  const prodEl = document.getElementById('tracking-product');
  if (prodEl) prodEl.textContent = `${order.ringkasan_item || 'Pesanan Galon'} · ${rupiah(order.total_harga)}`;
  const addrEl = document.getElementById('tracking-address');
  if (addrEl) addrEl.textContent = order.alamat_lengkap || currentCustomer?.alamat_lengkap || 'Alamat pengiriman';
  const distEl = document.getElementById('tracking-distance');
  if (distEl) distEl.textContent = Number(order.jarak_km || 0) > 0 ? `${Number(order.jarak_km).toFixed(1)} km` : 'Radius 5 km';

  const courierNameEl = document.getElementById('tracking-courier-name');
  const courierAvatarEl = document.getElementById('tracking-courier-avatar');
  const callBtn = document.getElementById('tracking-call-btn');
  if (order.nama_kurir) {
    if (courierNameEl) courierNameEl.textContent = order.nama_kurir;
    if (courierAvatarEl) courierAvatarEl.textContent = order.nama_kurir.trim().charAt(0).toUpperCase();
    if (callBtn && order.no_hp_kurir) callBtn.href = `tel:${order.no_hp_kurir}`;
  } else {
    if (courierNameEl) courierNameEl.textContent = 'Mencari Kurir Terdekat';
    if (courierAvatarEl) courierAvatarEl.textContent = 'K';
  }

  const proofWrap = document.getElementById('tracking-proof-wrap');
  const proofImg = document.getElementById('tracking-proof-img');
  if (order.foto_bukti_antar && proofWrap && proofImg) {
    proofImg.src = `../../../${order.foto_bukti_antar}`;
    proofWrap.hidden = false;
  } else if (proofWrap) {
    proofWrap.hidden = true;
  }

  const trackingStatus = document.getElementById('tracking-status');
  const etaEl = document.getElementById('tracking-eta');
  const stepMencari = document.getElementById('step-mencari');
  const stepJalan = document.getElementById('step-jalan');
  const stepSampai = document.getElementById('step-sampai');
  stepMencari?.classList.remove('done', 'active');
  stepJalan?.classList.remove('done', 'active');
  stepSampai?.classList.remove('done', 'active');
  stepMencari?.classList.add('done');

  if (order.status_pesanan === 'selesai' || order.status_antar === 'sampai_tujuan') {
    stepJalan?.classList.add('done');
    stepSampai?.classList.add('done');
    if (trackingStatus) trackingStatus.textContent = 'Pesanan sudah sampai tujuan';
    if (etaEl) etaEl.textContent = 'Selesai Diantar';
  } else if (order.status_antar === 'menuju_lokasi' || order.status_pesanan === 'dikirim') {
    stepJalan?.classList.add('active');
    if (trackingStatus) trackingStatus.textContent = 'Kurir sedang menuju lokasi Anda';
    if (etaEl) etaEl.textContent = '10 - 15 Menit';
  } else if (order.status_pesanan === 'dibatalkan') {
    if (trackingStatus) trackingStatus.textContent = 'Pesanan dibatalkan';
    if (etaEl) etaEl.textContent = 'Dibatalkan';
  } else {
    stepMencari?.classList.add('active');
    if (trackingStatus) trackingStatus.textContent = 'Menunggu penugasan kurir terdekat';
    if (etaEl) etaEl.textContent = '15 - 25 Menit';
  }
}

function renderOrdersHistory() {
  const container = document.getElementById('orders-history-list');
  if (!container) return;
  if (!customerOrders.length) {
    container.innerHTML = '<div class="order-hist-card"><small style="color:var(--muted)">Belum ada riwayat pesanan. Yuk pesan galon pertama Anda!</small></div>';
    return;
  }

  container.innerHTML = customerOrders.map((o) => {
    const isSelected = Number(o.transaksi_id) === Number(selectedOrderId);
    const pillClass = o.status_pesanan === 'selesai' ? 'teal' : o.status_pesanan === 'dibatalkan' ? 'red' : 'amber';
    let complainBtn = '';
    if (o.status_pesanan === 'selesai') {
      if (o.status_komplain) {
        complainBtn = `<span class="status-pill amber">Komplain: ${escapeHtml(o.status_komplain)}</span>`;
      } else {
        const finishedMs = o.waktu_update ? new Date(o.waktu_update.replace(' ', 'T')).getTime() : 0;
        const within24h = finishedMs > 0 && (Date.now() - finishedMs) <= 86400 * 1000;
        complainBtn = within24h
          ? `<button type="button" class="btn-mini warn" data-complain-id="${o.transaksi_id}">Ajukan Komplain</button>`
          : `<button type="button" class="btn-mini" disabled title="Batas SLA 1x24 jam telah lewat">SLA 24 Jam Habis</button>`;
      }
    }

    return `
      <div class="order-hist-card ${isSelected ? 'selected' : ''}" data-select-order="${o.transaksi_id}">
        <div class="order-hist-top">
          <strong>Pesanan #${o.transaksi_id}</strong>
          <span class="status-pill ${pillClass}">${escapeHtml(o.status_pesanan.replace('_', ' '))}</span>
        </div>
        <div class="order-hist-meta">
          ${escapeHtml(o.ringkasan_item || 'Pesanan GalonKu')}<br>
          <small style="color:var(--muted)">${escapeHtml(o.metode_bayar || 'tunai').toUpperCase()} (${escapeHtml(o.status_bayar || 'pending')}) · ${escapeHtml(o.created_at || '')}</small>
        </div>
        <div class="order-hist-foot">
          <b>${rupiah(o.total_harga)}</b>
          <div style="display:flex;gap:6px;align-items:center;">
            ${complainBtn}
            <button type="button" class="btn-mini" data-track-order="${o.transaksi_id}">Lacak</button>
          </div>
        </div>
      </div>`;
  }).join('');

  container.querySelectorAll('[data-track-order]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const found = customerOrders.find((x) => Number(x.transaksi_id) === Number(btn.dataset.trackOrder));
      if (found) {
        applyTrackingOrder(found);
        renderOrdersHistory();
        document.getElementById('tracking-screen')?.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });

  container.querySelectorAll('[data-complain-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openComplaintModal(btn.dataset.complainId);
    });
  });
}

async function loadCustomerOrders(updateTrackingScreen = true) {
  if (!currentCustomer?.user_id) return;
  try {
    const response = await fetch(`${API_BASE}pesanan.php?pembeli_id=${encodeURIComponent(currentCustomer.user_id)}`);
    const result = await response.json();
    if (result.status !== 'success') return;

    if (typeof result.poin_loyalitas !== 'undefined') {
      updatePointsDisplay(result.poin_loyalitas);
    }

    customerOrders = result.data || [];
    const latest = customerOrders[0];
    const activeOrderSub = document.getElementById('active-order-sub');
    const activeOrderTitle = document.getElementById('active-order-title');
    if (latest && activeOrderSub) {
      if (activeOrderTitle) activeOrderTitle.textContent = `Pesanan #${latest.transaksi_id}`;
      activeOrderSub.textContent = latest.status_antar === 'menuju_lokasi'
        ? `Kurir ${latest.nama_kurir || ''} sedang dalam perjalanan`
        : `Status: ${latest.status_pesanan.replace('_', ' ')} · ${rupiah(latest.total_harga)}`;
    }

    if (updateTrackingScreen || !selectedOrderId) {
      const target = customerOrders.find((o) => Number(o.transaksi_id) === Number(selectedOrderId)) || latest;
      if (target) applyTrackingOrder(target);
    }
    renderOrdersHistory();
  } catch (err) {
    console.warn('Gagal memuat status pesanan:', err);
  }
}

document.getElementById('tracking-chat-btn')?.addEventListener('click', () => {
  const order = customerOrders.find((o) => Number(o.transaksi_id) === Number(selectedOrderId));
  if (order?.no_hp_kurir) {
    const phone = order.no_hp_kurir.replace(/^0/, '62').replace(/[^0-9]/g, '');
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(`Halo Kak ${order.nama_kurir || 'Kurir'}, saya pemesan GalonKu #${order.transaksi_id}.`)}`, '_blank');
  } else {
    alert('Kurir belum ditugaskan atau nomor WhatsApp belum tersedia.');
  }
});

// ===== KOMPLAIN SLA 24 JAM =====
function openComplaintModal(transaksiId) {
  document.getElementById('complaint-trx-id').value = transaksiId;
  document.getElementById('complaint-order-info').textContent = `Komplain Pesanan #${transaksiId} (Berlaku maksimal 1x24 jam setelah selesai).`;
  document.getElementById('complaint-desc').value = '';
  document.getElementById('complaint-photo').value = '';
  document.getElementById('modal-complaint-customer').hidden = false;
}

document.getElementById('close-complaint-modal')?.addEventListener('click', () => {
  document.getElementById('modal-complaint-customer').hidden = true;
});

document.getElementById('customer-complaint-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const trxId = document.getElementById('complaint-trx-id').value;
  const kategori = document.getElementById('complaint-category').value;
  const deskripsi = document.getElementById('complaint-desc').value.trim();
  const photo = document.getElementById('complaint-photo').files[0];
  if (!photo) {
    alert('Foto bukti wajib diunggah.');
    return;
  }
  try {
    const form = new FormData();
    form.set('transaksi_id', trxId);
    form.set('pelapor_id', String(currentCustomer.user_id));
    form.set('kategori_masalah', kategori);
    form.set('deskripsi', deskripsi);
    form.set('foto_bukti', photo);

    const res = await fetch(`${API_BASE}buat_komplain.php`, { method: 'POST', body: form });
    const result = await res.json();
    if (!res.ok || result.status !== 'success') {
      throw new Error(result.message || 'Gagal mengirim komplain.');
    }
    document.getElementById('modal-complaint-customer').hidden = true;
    alert(result.message || 'Komplain berhasil dikirim!');
    await loadCustomerOrders(true);
  } catch (err) {
    alert(err.message);
  }
});

// ===== MANAJEMEN ALAMAT PELANGGAN =====
async function openAddressModal() {
  const modal = document.getElementById('modal-address');
  const container = document.getElementById('address-list-container');
  if (!modal || !container || !currentCustomer?.user_id) return;
  container.innerHTML = '<small style="color:var(--muted)">Memuat daftar alamat...</small>';
  modal.hidden = false;
  try {
    const res = await fetch(`${API_BASE}alamat.php?user_id=${encodeURIComponent(currentCustomer.user_id)}`);
    const result = await res.json();
    const list = result.data || [];
    container.innerHTML = list.length ? list.map((a) => `
      <div class="address-item ${a.is_utama ? 'main' : ''}">
        <div style="min-width:0;">
          <strong style="font-size:12.5px;display:block;">${escapeHtml(a.label_alamat)} ${a.is_utama ? '• Utama' : ''}</strong>
          <small style="font-size:11.5px;color:var(--muted);">${escapeHtml(a.alamat_lengkap)}</small>
        </div>
        ${a.is_utama ? '' : `<button type="button" class="btn-mini" data-set-addr="${a.alamat_id}" data-addr-text="${escapeHtml(a.alamat_lengkap)}">Pilih</button>`}
      </div>`).join('') : '<small style="color:var(--muted)">Belum ada alamat tersimpan.</small>';

    container.querySelectorAll('[data-set-addr]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const form = new FormData();
        form.set('action', 'set_main');
        form.set('user_id', String(currentCustomer.user_id));
        form.set('alamat_id', btn.dataset.setAddr);
        await fetch(`${API_BASE}alamat.php`, { method: 'POST', body: form });
        currentCustomer.alamat_id = Number(btn.dataset.setAddr);
        currentCustomer.alamat_lengkap = btn.dataset.addrText;
        document.getElementById('gps-status').textContent = currentCustomer.alamat_lengkap;
        const saved = JSON.parse(localStorage.getItem(customerUserKey) || '{}');
        saved.alamat_id = currentCustomer.alamat_id;
        saved.alamat_lengkap = currentCustomer.alamat_lengkap;
        localStorage.setItem(customerUserKey, JSON.stringify(saved));
        openAddressModal();
      });
    });
  } catch (err) {
    container.innerHTML = '<small style="color:var(--red)">Gagal memuat alamat.</small>';
  }
}

document.getElementById('profile-address-btn')?.addEventListener('click', openAddressModal);
document.getElementById('close-address-modal')?.addEventListener('click', () => {
  document.getElementById('modal-address').hidden = true;
});

document.getElementById('add-address-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentCustomer?.user_id) return;
  const label = document.getElementById('new-addr-label').value.trim();
  const full = document.getElementById('new-addr-full').value.trim();
  if (!full) return;

  const form = new FormData();
  form.set('action', 'save');
  form.set('user_id', String(currentCustomer.user_id));
  form.set('label_alamat', label);
  form.set('alamat_lengkap', full);
  form.set('latitude', String(registrationLocation?.latitude || -6.9175));
  form.set('longitude', String(registrationLocation?.longitude || 107.6191));

  try {
    const res = await fetch(`${API_BASE}alamat.php`, { method: 'POST', body: form });
    const result = await res.json();
    if (!res.ok || result.status !== 'success') throw new Error(result.message || 'Gagal menyimpan alamat.');

    currentCustomer.alamat_id = result.alamat_id;
    currentCustomer.alamat_lengkap = result.alamat_lengkap;
    document.getElementById('gps-status').textContent = result.alamat_lengkap;
    const saved = JSON.parse(localStorage.getItem(customerUserKey) || '{}');
    saved.alamat_id = result.alamat_id;
    saved.alamat_lengkap = result.alamat_lengkap;
    localStorage.setItem(customerUserKey, JSON.stringify(saved));
    document.getElementById('new-addr-label').value = '';
    document.getElementById('new-addr-full').value = '';
    openAddressModal();
  } catch (err) {
    alert(err.message);
  }
});

// ===== NAVIGASI LAYAR =====
function showScreen(id) {
  document.querySelectorAll('.mobile-screen').forEach((screen) => screen.classList.add('hidden'));
  if (id) {
    const target = document.getElementById(id);
    if (target) target.classList.remove('hidden');
  }
  document.querySelectorAll('.nav button').forEach((button) => button.classList.remove('active'));
}

document.getElementById('nav-home')?.addEventListener('click', () => {
  showScreen(null);
  document.getElementById('nav-home')?.classList.add('active');
});

document.getElementById('nav-products')?.addEventListener('click', () => {
  showScreen('catalog-screen');
  document.getElementById('nav-products')?.classList.add('active');
  renderCatalogGrids();
});

document.getElementById('nav-orders')?.addEventListener('click', async () => {
  showScreen('tracking-screen');
  document.getElementById('nav-orders')?.classList.add('active');
  await loadCustomerOrders(true);
});

document.getElementById('nav-account')?.addEventListener('click', () => {
  showScreen('profile-screen');
  document.getElementById('nav-account')?.classList.add('active');
});

document.getElementById('view-all-galon')?.addEventListener('click', () => document.getElementById('nav-products')?.click());
document.getElementById('catalog-back')?.addEventListener('click', () => document.getElementById('nav-home')?.click());
document.getElementById('tracking-back')?.addEventListener('click', () => document.getElementById('nav-home')?.click());
document.getElementById('profile-back')?.addEventListener('click', () => document.getElementById('nav-home')?.click());
document.getElementById('tracking')?.addEventListener('click', () => document.getElementById('nav-orders')?.click());
document.getElementById('view-orders')?.addEventListener('click', () => document.getElementById('nav-orders')?.click());
document.getElementById('bell-btn')?.addEventListener('click', () => document.getElementById('nav-orders')?.click());
document.getElementById('profile-orders-btn')?.addEventListener('click', () => document.getElementById('nav-orders')?.click());

document.getElementById('btn-logout-customer')?.addEventListener('click', () => {
  if (!currentCustomer) return;
  if (confirm(`Keluar dari akun ${currentCustomer.email}?`)) {
    localStorage.removeItem(customerTokenKey);
    localStorage.removeItem(customerUserKey);
    currentCustomer = null;
    selectedOrderId = null;
    showScreen(null);
    document.getElementById('auth-screen').hidden = false;
    document.getElementById('customer-app').hidden = true;
    document.getElementById('customer-nav').hidden = true;
  }
});

// Filter kategori & pencarian di Katalog
document.querySelectorAll('.category-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.category-chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    renderCatalogGrids();
  });
});

document.getElementById('search-input')?.addEventListener('input', renderCatalogGrids);

// Auto-login jika session tersimpan
const savedCustomer = localStorage.getItem(customerUserKey);
if (savedCustomer && localStorage.getItem(customerTokenKey)) {
  try {
    showCustomerApp(JSON.parse(savedCustomer));
  } catch {
    localStorage.removeItem(customerUserKey);
    localStorage.removeItem(customerTokenKey);
  }
} else {
  loadCatalog();
}
