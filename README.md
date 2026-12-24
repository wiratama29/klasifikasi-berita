# NEWSCLASS: Klasifikasi Berita (aplikasi web)

Halaman React untuk mencoba model klasifikasi berita. Modelnya sudah ada di dalam aplikasi (`public/model.json`),
jadi Python tidak perlu dijalankan.

## Cara menjalankan

```bash
npm install      # cukup sekali
npm run dev
```

Buka alamat yang muncul, biasanya http://localhost:5173.

## Fitur

| Fitur | Fungsi |
|---|---|
| Input judul | Memasukkan satu judul berita |
| Analisis | Menjalankan prediksi model (Logistic Regression): kategori, peluang 8 kategori, kata yang dikenal, dan bobot TF-IDF tiap kata |
| Upload CSV | Mengklasifikasikan banyak judul sekaligus (kolom `judul`, atau satu judul per baris) |
| Dashboard | Total prediksi, rata-rata keyakinan, kategori terbanyak, dan jumlah prediksi per kategori |
| Riwayat | Melihat hasil prediksi sebelumnya beserta kata kuncinya (500 terakhir, tersimpan di peramban) |
| Export Excel | Mengunduh hasil klasifikasi sebagai berkas `.xlsx` |

## Langkah pengujian

1. Jalankan `npm run dev`, lalu buka website NEWSCLASS.
2. Lihat bagian **Dashboard** di atas halaman (awalnya 0 prediksi).
3. Di **Uji Klasifikasi Judul Berita**, masukkan judul berita, atau klik salah satu **Contoh cepat**.
4. Klik **Analisis**.
5. Kategori, keyakinan, peluang 8 kategori, dan bobot TF-IDF tiap kata muncul. Dashboard dan Riwayat ikut bertambah.
6. Di **Upload CSV**, seret atau pilih berkas `public/contoh-judul.csv` (8 judul, satu untuk tiap kategori; bisa juga diunduh lewat tautan **Unduh contoh CSV**).
7. Hasil klasifikasi semua judul muncul dalam tabel.
8. Klik **Unduh Excel** untuk menyimpan `hasil-klasifikasi.xlsx`.

## Cara kerja

1. Halaman memuat `public/model.json`: daftar 40.000 kata, nilai IDF, dan bobot Logistic Regression untuk tiap kategori.
2. `src/model.ts` membersihkan teks, menghitung TF-IDF, lalu menghitung peluang tiap kategori langsung di peramban.
   Kontribusi tiap kata = nilai TF-IDF x bobot kata untuk kategori itu.
3. `src/csv.ts` membaca judul dari berkas CSV yang diunggah.
4. `src/App.tsx` menampilkan halaman, menyimpan riwayat di `localStorage`, dan membuat berkas Excel dengan `write-excel-file`.

## Memperbarui model

Setelah notebook dilatih ulang, jalankan di proyek `python/news-classification`:

```bash
python ekspor_model.py
```

Lalu jalankan `npm test` di folder ini untuk memastikan hitungan di web masih sama dengan model Python
(tes yang sama juga memeriksa pembaca CSV).

Rancangan tampilan dibuat dengan Google Stitch: https://stitch.google.com/projects/6319756813033066945
Angka di panel **Tentang Model** (akurasi, F1, jumlah data uji) disalin dari README proyek Python. Perbarui di `src/App.tsx` jika model dilatih ulang.
