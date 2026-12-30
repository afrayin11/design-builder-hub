# Roadmap — SOSRO DCC

## Brief utama — 30 Desember 2026
- [x] Audit awal kode, perhitungan, akun, izin, sumber bersama, modul, dan presentasi; perubahan bertahap, bukan pembangunan ulang.
- [x] Pertahankan akun admin yang ada sebagai username yusuf; login password dan logout berhasil diuji.
- [x] Hapus tombol OAuth; nonaktifkan Google/Lovable dan pendaftaran publik melalui pengaturan autentikasi.
- [x] Resolusi username di server, verifikasi password Cloud Auth, dan catatan percobaan login privat.
- [x] Pemulihan password ke email akun utama dan halaman reset publik; tautan tidak valid ditolak. Pengiriman email belum diuji.
- [x] Pemilihan SPV / ASM / SM setelah login dan Switch Profile tanpa perubahan izin atau filter; diuji pada 1280, 768, 390 px.
- [x] Tipografi Space Grotesk, palet forest/ivory/gold, kondisi kosong menggantikan laporan operasional contoh.
- [x] Sepuluh modul dan navigasi desktop/tablet/ponsel diuji; tidak ada overflow horizontal.
- [x] Snapshot presentasi tetap, keyboard, konsol presenter dan PDF tujuh slide dari snapshot yang sama diuji dengan fixture peramban saja.
- [x] Ekspor Excel mempertahankan angka dan konteks laporan; unduhan dan isi workbook diuji tanpa menyimpan fixture ke Cloud.
- [x] 123 tes perhitungan dan fitur lulus; pemeriksaan kode bersih; tinjauan keamanan login tidak menemukan temuan kritis/tinggi.
- [ ] Validasi angka, Sync, target, dan seluruh interpretasi presentasi dengan sumber resmi: menunggu sumber penjualan, stok dan target disinkronkan oleh pemilik. Belum ada sumber bersama saat audit.

## Batas yang harus ditampilkan jujur
- Tidak ada data area/SPV yang dapat mendukung ranking per wilayah; tidak membuat hierarki buatan.
- Stock & DOI tetap memakai posisi gudang dan rumus yang ada, bukan filter periode penjualan.
- Outlet tetap kumulatif tahun berjalan; kemasan Full Year memakai YTD. Penjelasan batas filter tetap terlihat, bukan klaim bahwa semua dimensi berlaku pada setiap modul.
- Ekspor PowerPoint adalah fondasi lanjutan, belum menjadi fitur unduh; tidak menampilkan tombol palsu.
- Email pemulihan dan pembatasan login bersamaan belum diuji end-to-end. Pengaturan hosted tidak dapat dibaca melalui akses shell; perubahan konfigurasi dikonfirmasi alat platform.
- DCC_INITIAL_PASSWORD tetap terenkripsi karena pemilik menolak penghapusannya; tidak lagi digunakan oleh kode setelah aktivasi.

## Email pemulihan — 30 Desember 2026
- [x] Ajukan perubahan email akun yang sama ke yusuf.yin118@gmail.com melalui Cloud Auth; ID akun tetap.
- [x] Login dan pemulihan mengikuti email resmi akun berdasarkan ID, bukan salinan email lama; empat tes mencakup email terkonfirmasi, perubahan tertunda, identitas salah, dan kegagalan layanan.
- [ ] Aktivasi email baru dan uji penerimaan tautan pemulihan menunggu pemilik mengonfirmasi perubahan email di kotak masuk lama/baru. Selama tertunda, alamat resmi akun masih alamat lama.
