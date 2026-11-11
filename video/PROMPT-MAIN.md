# Prompt: Video Remotion untuk Web Utama MTJM (versi 2 dari konsep yang sama)

Dipakai di Claude Code yang berjalan di folder project web (C:\ClaudeProject\WebEPC3D). Simpan file ini sebagai `video/PROMPT-MAIN.md`, lalu ketik: "Baca video/PROMPT-MAIN.md dan kerjakan tahap 1."

---

# ISI PROMPT

Project Remotion di `video/` sudah punya video untuk web portofolio (composition lama). Jangan ubah composition lama. Buat composition BARU bernama `MainSite` yang memakai konsep dan adegan pembuka yang sama, tetapi tujuan promosinya adalah WEB UTAMA MTJM (https://pt-mtjm.co.id), bukan web portofolio 3D.

## Yang dipakai ulang (jangan ditulis ulang)
- Adegan 1 (teks fade in), adegan 2 (Bumi malam), adegan 3 (titik proyek, teks layanan, counter): pakai komponen dan timing terbaru yang sudah ada, tanpa perubahan visual. Teks layanan tetap "Power plants · Boilers · Water treatment · Piping · and more".
- Komponen Cursor, Typewriter, jendela browser miring yang meluruskan diri, dan penutup logo MTJM.
- Pola konfigurasi: buat `video/src/config.main.ts` dan `video/src/script.main.ts` terpisah (jangan menimpa config.ts dan script.ts). Semua teks, angka, alamat web, dan durasi dibaca dari config.main.ts. Angka statistik tetap PLACEHOLDER (revisi setelah dikonfirmasi MTJM).

## Yang diganti: adegan 4-9 memakai tampilan ASLI web utama
Web utama adalah WordPress. Jangan membuat ulang komponennya. Gunakan tangkapan layar asli situs, lalu animasikan: gulir halus pada gambar panjang, crossfade antar halaman, dan kursor animasi di atasnya.

Struktur web utama yang sudah dicek (menu: Home, Project > List dan Images, Certificate, Contact, About, News; ada pengalih bahasa Id/En):
- Home: intro "Your Technical Partner", foto gas engine erection, "Our Services" (7 kartu: Power Plant, Mechanical, Electrical, Civil & Architecture, Water Treatment Plant, Storage Tank & Boilers, Relocation & Dismantling), "We operate throughout Indonesia", Our Projects (6 entri berfoto), grid logo klien, footer.
- /list/ (daftar proyek), /images/ (galeri), /services/, /about/, /contact/, halaman Certificate.

### Pengambilan tangkapan layar (tahap 1)
- Buat skrip `video/scripts/capture-main.ts` memakai Playwright. Tangkap halaman penuh (full page) pada lebar 1440 px dengan deviceScaleFactor 2, simpan ke `video/assets/main-site/` dengan nama jelas (home.png, services.png, list.png, images.png, certificate.png, contact.png).
- Gunakan VERSI BAHASA INGGRIS situs (pakai pengalih En; cari pola URL-nya). Jika versi Inggris tidak lengkap, laporkan ke saya sebelum lanjut.
- Sembunyikan elemen pengganggu sebelum menangkap (popup, banner cookie, tombol chat, bilah admin WordPress jika ada). Tunggu semua gambar dan font termuat (lazy load: gulir halaman sampai bawah dulu).
- Jangan mengubah isi teks atau gambar situs. Tangkapan layar harus apa adanya.
- Tambahkan script npm `capture:main` agar bisa diulang jika situs diperbarui. Folder aset ini boleh masuk git, kecuali jika ukurannya melebihi 30 MB total; kalau lebih, masukkan ke .gitignore dan jelaskan cara membuatnya ulang.
- Jika Playwright tidak bisa mengakses situs, berhenti dan beri tahu saya nama file yang saya harus siapkan manual.
- Setelah selesai, tampilkan ringkasan: file apa saja yang dihasilkan, ukuran piksel, dan apakah ada bagian yang tampak rusak.

### Adegan (target total sekitar 55-60 detik)
- Adegan 4 (0:30-0:36): jendela browser miring masuk dan meluruskan diri. Kursor klik kolom pencarian, mengetik "PT Multi Tehnik Jaya Mandiri" (dari config), hasil pertama bertuliskan pt-mtjm.co.id muncul dan diklik. Halaman home.png tampil.
- Adegan 5 (0:36-0:42): halaman Home menggulir perlahan dari hero ke bagian Our Services. Teks layar: "From power plants to water treatment." (config).
- Adegan 6 (0:42-0:47): kursor menyorot beberapa kartu layanan bergantian (Power Plant, Mechanical, Water Treatment), lalu klik menu "Project". Teks layar: "A track record across Indonesia."
- Adegan 7 (0:47-0:52): halaman daftar proyek (list.png) menggulir, lalu galeri (images.png). Teks layar: "Real projects. Real sites."
- Adegan 8 (0:52-0:56): bagian logo klien pada Home menggulir. Teks layar: "Trusted by industry leaders." Adegan opsional `showCertificate` (default false): halaman Certificate dengan teks "Certified and compliant" HANYA diaktifkan jika isi halaman benar-benar menampilkan sertifikat; saya yang memutuskan setelah melihat tangkapannya.
- Adegan 9 (0:56-1:01): kursor klik menu "Contact" (contact.png), lalu layar mengecil ke latar navy, logo MTJM muncul. Teks: "Visit pt-mtjm.co.id" (config). Tagline "Your Technical Partner" boleh tampil karena itu memang tagline web utama, dikontrol lewat config.

## Aturan
- Hanya tampilkan hal yang benar-benar ada di web utama. Jangan membuat halaman, menu, atau teks yang tidak ada di situs.
- Teks di layar wajib ada di semua adegan (video harus terbaca tanpa suara). Slot audio disiapkan, jangan mengunduh musik.
- 16:9, 1920x1080, 30 fps, render MP4 (H.264) ke `video/out/mainsite.mp4`; sediakan versi 1080x1080 sebagai cadangan. `video/out/` tetap di .gitignore, `video/` tetap dikecualikan dari build Next.js dan Vercel.
- Kecepatan interaksi sedikit lebih lambat dari natural supaya terbaca di LinkedIn.

## Cara kerja
Bertahap, render pratinjau setiap tahap (preview-main-stage1, dst), jelaskan singkat, dan tunggu saya sebelum lanjut:
1. Config.main + skrip tangkapan layar + hasil tangkapan (berhenti, saya cek gambarnya)
2. Composition MainSite dengan adegan 1-3 (dipakai ulang) + adegan 4-5
3. Adegan 6-8
4. Adegan 9 + render akhir

Di akhir, jelaskan cara mengganti teks, angka, dan halaman yang ditampilkan, serta cara merender ulang.
