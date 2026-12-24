// Model Logistic Regression dari notebook, dihitung langsung di peramban.
// public/model.json dibuat oleh ekspor_model.py di proyek python/news-classification.

export type Model = {
  kelas: string[]
  intersep: number[]
  stopword: string[]
  kata: Record<string, number[]> // kata -> [IDF, bobot tiap kelas]
}
export type Tebakan = { kategori: string; peluang: number }

// Harus sama dengan bersihkan_teks di notebook (bagian Anggota 3).
function bersihkanTeks(teks: string, stopword: string[]): string[] {
  return teks
    .toLowerCase()
    .replace(/https?:\/\/\S+|www\.\S+|<[^>]+>/g, ' ') // tautan dan tag HTML
    .replace(/\([\p{L}\p{N}_]+\/[\p{L}\p{N}_]+\)/gu, ' ') // inisial penulis, misalnya (abc/def)
    .split(/[^a-z]+/) // selain huruf a sampai z
    .filter((kata) => kata.length > 1 && !stopword.includes(kata))
}

export type NilaiKata = { kata: string; tfidf: number }

/**
 * Kata setelah dibersihkan (tanpa duplikat), dan nilai TF-IDF kata yang dikenal model.
 * TF-IDF: (1 + ln(jumlah kemunculan)) x IDF, lalu dibagi panjang vektornya.
 */
export function hitungTfidf(model: Model, teks: string): { token: string[]; nilai: NilaiKata[] } {
  const jumlah = new Map<string, number>()
  for (const kata of bersihkanTeks(teks, model.stopword)) jumlah.set(kata, (jumlah.get(kata) ?? 0) + 1)
  const nilai = [...jumlah]
    .filter(([kata]) => Object.hasOwn(model.kata, kata))
    .map(([kata, n]) => ({ kata, tfidf: (1 + Math.log(n)) * model.kata[kata][0] }))
  const panjang = Math.sqrt(nilai.reduce((total, { tfidf }) => total + tfidf * tfidf, 0))
  return { token: [...jumlah.keys()], nilai: nilai.map(({ kata, tfidf }) => ({ kata, tfidf: tfidf / panjang })) }
}

/** Sumbangan satu kata ke skor sebuah kategori: nilai TF-IDF x bobot Logistic Regression. */
export const kontribusi = (model: Model, { kata, tfidf }: NilaiKata, kategori: string) =>
  tfidf * model.kata[kata][model.kelas.indexOf(kategori) + 1]

/** Semua kategori, diurutkan dari peluang tertinggi. `null` jika tidak ada kata yang dikenal model. */
export function tebakKategori(model: Model, teks: string): Tebakan[] | null {
  const { nilai } = hitungTfidf(model, teks)
  if (nilai.length === 0) return null

  // Logistic Regression: skor tiap kelas diubah menjadi peluang dengan softmax.
  const pangkat = model.kelas.map((kategori, i) =>
    Math.exp(nilai.reduce((skor, n) => skor + kontribusi(model, n, kategori), model.intersep[i])),
  )
  const total = pangkat.reduce((a, b) => a + b)
  return model.kelas
    .map((kategori, i) => ({ kategori, peluang: pangkat[i] / total }))
    .sort((a, b) => b.peluang - a.peluang)
}
