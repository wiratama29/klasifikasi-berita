import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import writeExcelFile from 'write-excel-file/browser'
import { bacaJudulCsv } from './csv'
import { hitungTfidf, kontribusi, tebakKategori, type Model, type NilaiKata, type Tebakan } from './model'

// Di bawah batas ini model dianggap belum yakin (sama dengan penjelasan di notebook).
const BATAS_YAKIN = 0.5
const TIDAK_DIKENALI = 'Tidak dikenali'
const KUNCI_RIWAYAT = 'riwayat'
// shortcut: riwayat disimpan di localStorage peramban (maks. sekitar 5 MB), naikkan batas ini hanya jika pindah ke server
const MAKS_RIWAYAT = 500

// Warna tiap kategori dari design system Stitch: [teks/batang, latar label].
const WARNA: Record<string, [string, string]> = {
  Ekonomi: ['#2c5e4f', '#edf4f1'],
  'Gaya Hidup': ['#7a4b6b', '#f6eff4'],
  Hiburan: ['#8c4f3e', '#f8f0ed'],
  Internasional: ['#345678', '#eef2f7'],
  Nasional: ['#5b4a8b', '#f2f0f8'],
  Olahraga: ['#56661c', '#f3f5ea'],
  Otomotif: ['#7d5a12', '#f8f2e4'],
  Teknologi: ['#1f6680', '#ebf4f7'],
}
const warna = (kategori: string) => WARNA[kategori] ?? ['#414753', '#f2f3ff']

// Judul dari public/contoh-judul.csv; model menebak kedelapannya dengan benar.
const CONTOH: Record<string, string> = {
  Ekonomi: 'Harga emas Antam turun, investor diminta tetap tenang',
  'Gaya Hidup': 'Lima tips tidur nyenyak agar tubuh tetap bugar',
  Hiburan: 'Penyanyi Raisa gelar konser tunggal di Jakarta',
  Internasional: 'Presiden Amerika Serikat bertemu Perdana Menteri Jepang di Tokyo',
  Nasional: 'DPR sahkan RUU Penyesuaian Pidana menjadi undang-undang',
  Olahraga: 'Timnas Indonesia menang 2-0 atas Vietnam di Stadion Gelora Bung Karno',
  Otomotif: 'Toyota luncurkan mobil hybrid baru dengan harga terjangkau',
  Teknologi: 'Samsung rilis ponsel lipat terbaru dengan kamera 200 MP',
}

type Prediksi = { waktu: number; judul: string; kategori: string; peluang: number | null; kunci?: string[] }
type Analisis = { tebakan: Tebakan[]; token: string[]; kata: (NilaiKata & { kontribusi: number })[] }

const fokus =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-utama disabled:opacity-60'
const tombolUtama = `rounded bg-utama px-4 py-2 text-sm font-medium text-white hover:bg-utama-terang ${fokus}`
const tombolBiasa = `rounded border border-garis bg-white px-4 py-2 text-sm font-medium hover:bg-latar-redup ${fokus}`
const kartu = 'rounded-lg border border-garis bg-white'
const kepalaKartu = 'flex flex-wrap items-center justify-between gap-2 border-b border-garis px-5 py-3'
const judulKartu = 'text-[15px] font-semibold'
const labelKecil = 'text-xs font-medium tracking-wide text-teks-redup uppercase'

const angka = (n: number, digit = 1) =>
  n.toLocaleString('id-ID', { minimumFractionDigits: digit, maximumFractionDigits: digit })
const persen = (peluang: number | null) => (peluang === null ? '-' : `${angka(peluang * 100)}%`)

function analisisTeks(model: Model, teks: string): Analisis | null {
  const tebakan = tebakKategori(model, teks)
  if (!tebakan) return null
  const { token, nilai } = hitungTfidf(model, teks)
  const kata = nilai
    .map((n) => ({ ...n, kontribusi: kontribusi(model, n, tebakan[0].kategori) }))
    .sort((a, b) => b.kontribusi - a.kontribusi)
  return { tebakan, token, kata }
}

const keRiwayat = (judul: string, a: Analisis | null): Prediksi => ({
  waktu: Date.now(),
  judul,
  kategori: a?.tebakan[0].kategori ?? TIDAK_DIKENALI,
  peluang: a?.tebakan[0].peluang ?? null,
  kunci: a?.kata.filter((k) => k.kontribusi > 0).slice(0, 3).map((k) => k.kata) ?? [],
})

function unduhExcel(daftar: Prediksi[], namaBerkas: string) {
  return writeExcelFile([
    ['Waktu', 'Judul', 'Kategori', 'Keyakinan (%)', 'Kata kunci'],
    ...daftar.map((p) => [
      new Date(p.waktu).toLocaleString('id-ID'),
      p.judul,
      p.kategori,
      p.peluang === null ? null : Math.round(p.peluang * 1000) / 10,
      p.kunci?.join(', ') ?? '',
    ]),
  ]).toFile(namaBerkas)
}

export default function App() {
  const [model, setModel] = useState<Model | null>(null)
  const [gagalMuat, setGagalMuat] = useState(false)
  const [teks, setTeks] = useState('')
  const [analisis, setAnalisis] = useState<Analisis | null>(null)
  const [galat, setGalat] = useState('')
  const [berkas, setBerkas] = useState<{ nama: string; hasil: Prediksi[] } | null>(null)
  const [galatCsv, setGalatCsv] = useState('')
  const [riwayat, setRiwayat] = useState<Prediksi[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(KUNCI_RIWAYAT) ?? '[]')
    } catch {
      return []
    }
  })
  const kotakTeks = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    fetch('/model.json')
      .then((respons) => respons.json())
      .then(setModel)
      .catch(() => setGagalMuat(true))
  }, [])

  useEffect(() => localStorage.setItem(KUNCI_RIWAYAT, JSON.stringify(riwayat)), [riwayat])

  const catat = (baru: Prediksi[]) => setRiwayat((lama) => [...baru, ...lama].slice(0, MAKS_RIWAYAT))

  function analisisSatu(e: SubmitEvent) {
    e.preventDefault()
    if (!model) return
    const hasil = analisisTeks(model, teks)
    setAnalisis(hasil)
    setGalat(hasil ? '' : 'Tidak ada kata yang dikenal model. Coba judul lain atau tambahkan isi berita.')
    if (hasil) catat([keRiwayat(teks.trim(), hasil)])
  }

  function hapus() {
    setTeks('')
    setAnalisis(null)
    setGalat('')
    kotakTeks.current?.focus()
  }

  function pakaiContoh(judul: string) {
    setTeks(judul)
    kotakTeks.current?.focus()
  }

  async function klasifikasiBerkas(file: File) {
    if (!model) return
    const hasil = bacaJudulCsv(await file.text()).map((judul) => keRiwayat(judul, analisisTeks(model, judul)))
    setBerkas(hasil.length ? { nama: file.name, hasil } : null)
    setGalatCsv(hasil.length ? '' : `Tidak ada judul di berkas ${file.name}.`)
    catat(hasil)
  }

  function hapusRiwayat() {
    if (confirm('Hapus semua riwayat prediksi?')) setRiwayat([])
  }

  const yakin = riwayat.filter((p) => p.peluang !== null)
  const jumlahPer = (kategori: string) => riwayat.filter((p) => p.kategori === kategori).length
  const [teratas, kedua] = (model?.kelas ?? []).toSorted((a, b) => jumlahPer(b) - jumlahPer(a))
  // Seri jika dua kategori teratas sama banyak, supaya tidak ada kategori yang tampak menang.
  const terbanyak = !riwayat.length || !teratas ? '-' : jumlahPer(teratas) === jumlahPer(kedua) ? 'Seri' : teratas

  return (
    <div className="min-h-screen bg-white text-teks">
      <header className="border-b border-garis">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-4">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h1 className="text-xl font-bold tracking-tight">NEWSCLASS</h1>
            <p className="text-sm text-teks-redup">Klasifikasi Judul Berita Bahasa Indonesia</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            <p>
              <span className="text-teks-redup">Model:</span> <span className="font-medium">TF-IDF + Regresi Logistik</span>
            </p>
            <p role="status" className="flex items-center gap-2 font-medium">
              <span
                aria-hidden
                className={`size-2 rounded-full ${gagalMuat ? 'bg-galat' : model ? 'bg-[#2e7d4f]' : 'bg-garis-tegas'}`}
              />
              {gagalMuat ? 'Model gagal dimuat' : model ? `Model siap (${model.kelas.length} kelas)` : 'Memuat model...'}
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-6">
        {gagalMuat && (
          <p role="alert" className="rounded-lg border border-galat p-4 text-sm text-galat">
            Model gagal dimuat. Coba muat ulang halaman ini.
          </p>
        )}

        <section aria-labelledby="judul-dashboard">
          <h2 id="judul-dashboard" className="mb-3 text-[15px] font-semibold">
            Dashboard
          </h2>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Statistik label="Total prediksi" nilai={riwayat.length.toLocaleString('id-ID')} />
            <Statistik
              label="Rata-rata keyakinan"
              nilai={yakin.length ? persen(yakin.reduce((a, p) => a + p.peluang!, 0) / yakin.length) : '-'}
              aksen
            />
            <Statistik label="Kategori terbanyak" nilai={terbanyak} />
            <Statistik
              label="Belum yakin (di bawah 50%)"
              nilai={yakin.filter((p) => p.peluang! < BATAS_YAKIN).length.toLocaleString('id-ID')}
            />
          </dl>
        </section>

        <section aria-labelledby="judul-uji" className="rounded-lg border border-garis bg-latar-redup p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="judul-uji" className={judulKartu}>
              Uji Klasifikasi Judul Berita
            </h2>
            <p className="text-sm text-teks-redup">Masukkan judul berita, atau pilih contoh di bawah.</p>
          </div>
          <form onSubmit={analisisSatu}>
            <label htmlFor="teks" className="sr-only">
              Judul berita
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <textarea
                id="teks"
                ref={kotakTeks}
                rows={2}
                required
                value={teks}
                onChange={(e) => setTeks(e.target.value)}
                aria-describedby="petunjuk"
                placeholder="Contoh: Bank Indonesia tahan suku bunga acuan di level 6 persen"
                className={`field-sizing-content min-h-10 w-full flex-1 resize-none rounded border border-garis bg-white px-3 py-2 leading-6 placeholder:text-garis-tegas ${fokus}`}
              />
              <div className="flex gap-2">
                <button type="submit" disabled={!model} className={`${tombolUtama} min-h-10`}>
                  Analisis
                </button>
                <button type="button" onClick={hapus} className={`${tombolBiasa} min-h-10`}>
                  Hapus
                </button>
              </div>
            </div>
            <p id="petunjuk" className="mt-1 text-sm text-teks-redup">
              Boleh ditambah isi berita agar hasilnya lebih tepat.
            </p>
          </form>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">Contoh cepat:</span>
            {Object.entries(CONTOH).map(([kategori, judul]) => (
              <button
                key={kategori}
                type="button"
                onClick={() => pakaiContoh(judul)}
                title={judul}
                className={`rounded border border-garis bg-white px-2.5 py-1 text-xs font-medium hover:border-garis-tegas ${fokus}`}
              >
                {kategori}
              </button>
            ))}
          </div>
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="space-y-6" aria-live="polite">
            {analisis ? (
              <HasilAnalisis analisis={analisis} />
            ) : (
              <section className={`${kartu} p-5`}>
                <h2 className={judulKartu}>Prediksi Teratas</h2>
                <p className={`mt-2 text-sm ${galat ? 'text-galat' : 'text-teks-redup'}`}>
                  {galat || 'Masukkan judul berita lalu klik Analisis. Hasilnya muncul di sini.'}
                </p>
              </section>
            )}
          </div>
          <div className="space-y-6">
            {analisis && <DistribusiPeluang tebakan={analisis.tebakan} />}
            <section aria-labelledby="judul-distribusi" className={kartu}>
              <div className={kepalaKartu}>
                <h2 id="judul-distribusi" className={judulKartu}>
                  Distribusi Kategori Riwayat
                </h2>
                <p className="text-sm text-teks-redup">Total: {riwayat.length.toLocaleString('id-ID')} prediksi</p>
              </div>
              {model ? (
                <ul className="space-y-3 p-5">
                  {[...model.kelas, TIDAK_DIKENALI]
                    .map((kategori) => ({ kategori, jumlah: jumlahPer(kategori) }))
                    .filter(({ kategori, jumlah }) => jumlah > 0 || kategori !== TIDAK_DIKENALI)
                    .sort((a, b) => b.jumlah - a.jumlah)
                    .map(({ kategori, jumlah }) => (
                      <Batang
                        key={kategori}
                        kategori={kategori}
                        nilai={jumlah.toLocaleString('id-ID')}
                        lebar={riwayat.length ? jumlah / riwayat.length : 0}
                      />
                    ))}
                </ul>
              ) : (
                <p className="p-5 text-sm text-teks-redup">Memuat model...</p>
              )}
            </section>
          </div>
        </div>

        <section aria-labelledby="judul-upload" className={kartu}>
          <div className={kepalaKartu}>
            <h2 id="judul-upload" className={judulKartu}>
              Upload CSV
            </h2>
            <a href="/contoh-judul.csv" download className={`text-sm font-medium text-utama hover:underline ${fokus}`}>
              Unduh contoh CSV
            </a>
          </div>
          <div className="p-5">
            <label
              htmlFor="berkas"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                const file = e.dataTransfer.files[0]
                if (file) klasifikasiBerkas(file)
              }}
              className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-garis bg-latar-redup px-6 py-8 text-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-utama hover:border-utama"
            >
              <svg aria-hidden viewBox="0 0 24 24" className="mb-1 size-6 fill-none stroke-utama stroke-[1.5]">
                <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M12 17v-6 M9.5 13.5 12 11l2.5 2.5" />
              </svg>
              <span className="text-sm font-medium">
                Seret berkas CSV ke sini atau <span className="text-utama underline">pilih berkas</span>
              </span>
              <span className="text-sm text-teks-redup">Kolom judul, atau satu judul per baris</span>
              <input
                id="berkas"
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                disabled={!model}
                onChange={async (e) => {
                  const input = e.currentTarget
                  if (input.files?.[0]) await klasifikasiBerkas(input.files[0])
                  input.value = '' // supaya berkas yang sama bisa diunggah lagi
                }}
                className="sr-only"
              />
            </label>
            <div aria-live="polite">
              {galatCsv && <p className="mt-4 rounded-lg border border-galat p-4 text-sm text-galat">{galatCsv}</p>}
              {berkas && (
                <>
                  <div className="mt-5 mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm text-teks-redup">
                      <span className="font-medium text-teks">{berkas.nama}</span>: {berkas.hasil.length} judul
                      diklasifikasikan
                    </p>
                    <button
                      type="button"
                      onClick={() => unduhExcel(berkas.hasil, 'hasil-klasifikasi.xlsx')}
                      className={tombolUtama}
                    >
                      Unduh Excel
                    </button>
                  </div>
                  <Tabel daftar={berkas.hasil} />
                </>
              )}
            </div>
          </div>
        </section>

        <section aria-labelledby="judul-riwayat" className={kartu}>
          <div className={kepalaKartu}>
            <h2 id="judul-riwayat" className={`${judulKartu} flex items-center gap-2`}>
              Riwayat Prediksi
              <span className="rounded border border-garis px-1.5 text-xs font-medium tabular-nums">
                {riwayat.length}
              </span>
            </h2>
            {riwayat.length > 0 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => unduhExcel(riwayat, 'riwayat-klasifikasi.xlsx')}
                  className={`${tombolBiasa} py-1.5`}
                >
                  Unduh Excel
                </button>
                <button
                  type="button"
                  onClick={hapusRiwayat}
                  className={`${tombolBiasa} py-1.5 text-galat hover:border-galat`}
                >
                  Hapus riwayat
                </button>
              </div>
            )}
          </div>
          <div className="p-5">
            {riwayat.length === 0 ? (
              <p className="text-sm text-teks-redup">Belum ada prediksi.</p>
            ) : (
              <>
                <Tabel daftar={riwayat} lengkap />
                <p className="mt-2 text-xs text-teks-redup">
                  Menyimpan {MAKS_RIWAYAT} prediksi terakhir di peramban ini.
                </p>
              </>
            )}
          </div>
        </section>

        <section aria-labelledby="judul-model" className="rounded-lg border border-garis bg-latar-redup p-5">
          <h2 id="judul-model" className={`${judulKartu} mb-3`}>
            Tentang Model
          </h2>
          {/* Angka evaluasi dari README proyek python/news-classification; perbarui jika model dilatih ulang. */}
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
            <Info label="Algoritma" nilai="Regresi Logistik + TF-IDF" />
            <Info label="Kosakata" nilai={model ? `${Object.keys(model.kata).length.toLocaleString('id-ID')} kata` : '-'} />
            <Info label="Akurasi" nilai="87,0% (judul + isi), 81,3% (judul saja)" />
            <Info label="F1 macro" nilai="0,864" />
            <Info label="Data uji" nilai="5.921 berita" />
            <Info label="Sumber data" nilai="CLICK-ID, Tempo, Kompas" />
          </dl>
        </section>
      </main>

      <footer className="border-t border-garis">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-6 py-4 text-xs text-teks-redup">
          <p>NEWSCLASS · Tugas Kelompok Kecerdasan Buatan</p>
          <p>Inferensi berjalan sepenuhnya di peramban, tanpa mengirim data ke server.</p>
        </div>
      </footer>
    </div>
  )
}

function Statistik({ label, nilai, aksen }: { label: string; nilai: string; aksen?: boolean }) {
  return (
    <div className={`${kartu} px-4 py-3`}>
      <dt className="text-sm text-teks-redup">{label}</dt>
      <dd className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${aksen ? 'text-utama' : ''}`}>{nilai}</dd>
    </div>
  )
}

function Info({ label, nilai }: { label: string; nilai: string }) {
  return (
    <div>
      <dt className={labelKecil}>{label}</dt>
      <dd className="mt-1">{nilai}</dd>
    </div>
  )
}

function LabelKategori({ kategori }: { kategori: string }) {
  const [teks, latar] = warna(kategori)
  return (
    <span className="rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap" style={{ color: teks, backgroundColor: latar }}>
      {kategori}
    </span>
  )
}

function Batang({ kategori, nilai, lebar }: { kategori: string; nilai: string; lebar: number }) {
  return (
    <li>
      <div className="mb-1 flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-2">
          <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: warna(kategori)[0] }} />
          {kategori}
        </span>
        <span className="font-medium tabular-nums">{nilai}</span>
      </div>
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-latar-redup">
        <div className="h-full rounded-full" style={{ width: `${lebar * 100}%`, backgroundColor: warna(kategori)[0] }} />
      </div>
    </li>
  )
}

function HasilAnalisis({ analisis: { tebakan, token, kata } }: { analisis: Analisis }) {
  const [pertama, kedua] = tebakan
  const dikenal = new Set(kata.map((k) => k.kata))
  return (
    <>
      <section aria-labelledby="judul-prediksi" className={`${kartu} p-5`}>
        <h2 id="judul-prediksi" className={judulKartu}>
          Prediksi Teratas
        </h2>
        <div className="mt-4 flex items-end justify-between gap-4">
          <div>
            <p className={labelKecil}>Kategori terpilih</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight" style={{ color: warna(pertama.kategori)[0] }}>
              {pertama.kategori}
            </p>
          </div>
          <div className="text-right">
            <p className={labelKecil}>Keyakinan</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-utama tabular-nums">{persen(pertama.peluang)}</p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-garis pt-4 text-sm">
          <div>
            <dt className="text-teks-redup">Selisih dengan #2 ({kedua.kategori})</dt>
            <dd className="mt-0.5 font-medium tabular-nums">+{angka((pertama.peluang - kedua.peluang) * 100)} poin</dd>
          </div>
          <div>
            <dt className="text-teks-redup">Kata dikenal model</dt>
            <dd className="mt-0.5 font-medium tabular-nums">
              {kata.length} dari {token.length} kata
            </dd>
          </div>
        </dl>
        <p className={`${labelKecil} mt-4 mb-2`}>Kata setelah dibersihkan</p>
        <ul className="flex flex-wrap gap-1.5">
          {token.map((t) => (
            <li
              key={t}
              className={`rounded border px-2 py-0.5 text-xs ${dikenal.has(t) ? 'border-garis bg-latar-redup' : 'border-dashed border-garis text-teks-redup line-through'}`}
            >
              {t}
              {!dikenal.has(t) && <span className="sr-only"> (tidak dikenal model)</span>}
            </li>
          ))}
        </ul>
        {kata.length < token.length && (
          <p className="mt-2 text-xs text-teks-redup">Kata bercoret tidak ada di kosakata model, jadi tidak dihitung.</p>
        )}
        {pertama.peluang < BATAS_YAKIN && (
          <p className="mt-4 rounded border border-garis bg-latar-redup p-3 text-sm">
            Model belum yakin, karena peluang tertingginya di bawah 50%. Coba tambahkan isi berita.
          </p>
        )}
      </section>

      <section aria-labelledby="judul-bobot" className={kartu}>
        <div className={kepalaKartu}>
          <h2 id="judul-bobot" className={judulKartu}>
            Bobot Fitur TF-IDF
          </h2>
          <p className="text-sm text-teks-redup">Kelas: {pertama.kategori}</p>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className={labelKecil}>
              <th scope="col" className="px-5 py-2 text-left font-medium">Kata</th>
              <th scope="col" className="px-5 py-2 text-right font-medium">TF-IDF</th>
              <th scope="col" className="px-5 py-2 text-right font-medium">Kontribusi</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {kata.slice(0, 8).map((k) => (
              <tr key={k.kata} className="border-t border-garis">
                <td className="px-5 py-2">{k.kata}</td>
                <td className="px-5 py-2 text-right">{angka(k.tfidf, 3)}</td>
                <td className={`px-5 py-2 text-right font-medium ${k.kontribusi >= 0 ? 'text-[#2e7d4f]' : 'text-galat'}`}>
                  {k.kontribusi >= 0 ? '+' : ''}
                  {angka(k.kontribusi, 3)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="border-t border-garis px-5 py-3 text-xs text-teks-redup">
          Kontribusi = TF-IDF × bobot kata untuk kelas {pertama.kategori}.
          {kata.length > 8 && ` Menampilkan 8 dari ${kata.length} kata.`}
        </p>
      </section>
    </>
  )
}

function DistribusiPeluang({ tebakan }: { tebakan: Tebakan[] }) {
  return (
    <section aria-labelledby="judul-peluang" className={kartu}>
      <div className="border-b border-garis px-5 py-3">
        <h2 id="judul-peluang" className={judulKartu}>
          Distribusi Probabilitas ({tebakan.length} Kategori)
        </h2>
        <p className="mt-0.5 text-sm text-teks-redup">Peluang tiap kategori dari Regresi Logistik (softmax).</p>
      </div>
      <ul className="space-y-3 p-5">
        {tebakan.map(({ kategori, peluang }) => (
          <Batang key={kategori} kategori={kategori} nilai={persen(peluang)} lebar={peluang} />
        ))}
      </ul>
    </section>
  )
}

function Tabel({ daftar, lengkap }: { daftar: Prediksi[]; lengkap?: boolean }) {
  const sel = 'border-b border-garis px-3 py-2 text-left align-top'
  return (
    <div className="max-h-96 overflow-auto rounded border border-garis">
      <table className="w-full text-sm">
        <thead className={`sticky top-0 bg-latar-redup ${labelKecil}`}>
          <tr>
            <th scope="col" className={`${sel} font-medium`}>Judul berita</th>
            <th scope="col" className={`${sel} font-medium`}>Kategori</th>
            <th scope="col" className={`${sel} text-right font-medium`}>Keyakinan</th>
            {lengkap && <th scope="col" className={`${sel} font-medium`}>Kata kunci</th>}
            {lengkap && <th scope="col" className={`${sel} text-right font-medium`}>Waktu</th>}
          </tr>
        </thead>
        <tbody>
          {daftar.map((p, i) => (
            <tr key={i}>
              <td className={`${sel} max-w-md min-w-56`}>
                <span className="line-clamp-2">{p.judul}</span>
              </td>
              <td className={sel}>
                <LabelKategori kategori={p.kategori} />
              </td>
              <td className={`${sel} text-right tabular-nums`}>{persen(p.peluang)}</td>
              {lengkap && <td className={`${sel} text-teks-redup`}>{p.kunci?.join(', ') || '-'}</td>}
              {lengkap && (
                <td className={`${sel} text-right whitespace-nowrap text-teks-redup tabular-nums`}>
                  {new Date(p.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
