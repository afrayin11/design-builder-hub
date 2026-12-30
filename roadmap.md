# Roadmap — redesign SOSRO DCC

- [x] Kerangka aplikasi baru (sidebar 10 modul, header, filter global, navigasi mobile)
- [x] Sudut pandang peran SPV / ASM / Sales Manager
- [x] Modul: Executive Overview, Sales Performance, Distribution & Outlet, Brand & Product, Stock & Inventory
- [x] Business Alert Center, Data Center, Target Management, Report & Export, Settings
- [x] Mode Presentasi: persiapan, panggung 16:9, layar penuh, konsol presenter, snapshot data
- [x] Uji 375 / 390 / 768 / 1024 / 1440 / 1920 px, unduhan CSV, pintasan keyboard, layar audiens terpisah
- [x] Login per orang; peran SPV / ASM / Sales Manager melekat pada akun (jawaban pengguna)
- [x] Data penjualan, target, dan stok disimpan bersama untuk tim: satu kali Sync terlihat di semua perangkat (jawaban pengguna)

- [x] Orang pertama yang masuk menjadi admin (dikonfirmasi); akun berikutnya menunggu penetapan peran
- [x] Admin + Sales Manager can Sync/manage targets, ASM/SPV read-only; admin alone manages users/config
- [x] Sync audit (actor, timestamp, source, result, count), target before/after history with reason
- [x] Confirmation, import validation, duplicate detection, optimistic concurrency (no accidental overwrite)

- [x] Profil tambahan: nama dan preferensi yang dapat diedit sendiri

## Brief principal — 30 Dec 2026
- [x] Audit awal: satu akun admin, belum ada sumber bersama; modul dan presentasi sudah tersedia.
- [ ] Pertahankan admin yang ada sebagai akun yusuf; jangan putus akses atau kepemilikan data.
- [ ] Pemilihan SPV / ASM / SM dan Switch Profile tanpa perubahan izin atau filter.
- [ ] Tipografi Space Grotesk; kondisi kosong menggantikan data contoh.
- [ ] Login username/password dan pemulihan password; hapus OAuth setelah login baru berhasil diuji.
- [ ] Pengujian alur baru dan audit fitur yang dipertahankan.
