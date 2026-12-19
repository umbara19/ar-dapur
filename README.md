# AR Dapur · 6 benda dapur 3D

Taruh **6 benda dapur 3D** di lantai ruanganmu lewat kamera HP. **Tanpa QR, tanpa install aplikasi.**
Pilih **"Semua benda"** supaya keenamnya muncul sekaligus. Tiap benda punya tempat sendiri,
disebar di satu ruangan (area ±4,5 × 3,5 m), jarak antar benda sekitar 2 meter, masing-masing dengan alas warna dan papan nama.

**Website:** https://umbara19.github.io/ar-dapur/

| Benda | Ciri yang mudah dikenali |
|---|---|
| Rice Cooker | badan putih, tombol oranye, lampu hijau |
| Blender | gelas bening berisi jus jeruk |
| Teko | teko stainless dengan corong dan pegangan |
| Panci | panci merah bertutup |
| Wajan | wajan hitam berisi telur ceplok |
| Talenan & Pisau | talenan kayu, pisau, dan tomat |

| HP | Teknologi AR | File |
|---|---|---|
| iPhone / iPad | Mode kamera + sensor gerak (gyro.js): 6 benda terpisah di sekelilingmu, bisa digeser satu-satu. Satu benda: AR Quick Look | `models/*.glb`, `models/*.usdz` |
| Android | WebXR khusus (ar.js): 6 benda terpisah, bisa digeser satu-satu | `models/*.glb` |
| Laptop | Pratinjau 3D (putar & zoom) + QR untuk membuka website di HP | `models/*.glb` |

## Versi ruangan (link berbeda)
| Link | Isi |
|---|---|
| https://umbara19.github.io/ar-dapur/ruangan/ | **Ruang Dapur (untuk iPhone)**: ruang dapur 3D seukuran asli (lantai keramik, kitchen set, kompor, bak cuci, kulkas, jendela, meja makan) + 6 benda dapur di tempatnya |
| https://umbara19.github.io/ar-dapur/garasi/ | **Ruang Garasi (untuk Android)**: garasi 3D seukuran asli (pintu garasi, meja kerja, rak besi) + 4 benda: motor, sepeda, kotak perkakas, tangga lipat |

Halaman utama (6 benda dapur saja, tanpa ruangan) tetap seperti semula.
Kalau izin sensor gerak di iPhone ditolak, kamera tetap terbuka dan sekeliling dilihat dengan menggeser layar.

Saat kamera nyala, kamu berdiri di tengah ruangan 3D (`room.js`). Setiap benda punya label nama dan bisa digeser sendiri
ke meja/lantai lain, benda lain tetap di tempatnya. iPhone: kamera + sensor gerak. Android: WebXR (ketuk lantai sekali).
Model ruangan dibuat oleh `tools/build-rooms.html` → `models/room/*.glb`, `models/scene-*.json`, `img/room/*.png`.

## Cara membuat ulang model
1. `python tools/server.py`, lalu buka `http://localhost:8082/tools/build.html`.
   Halaman ini membuat model dengan three.js lalu menyimpan `models/*.glb`, `models/products.json`, dan `img/thumb-*.png`.
2. `python tools/glb_to_usdz.py` mengubah GLB ke USDZ untuk iPhone (butuh `pip install usd-core numpy`).

Model 3D dibuat sederhana dari bentuk dasar untuk tugas kuliah.
