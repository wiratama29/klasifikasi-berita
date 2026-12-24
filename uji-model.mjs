// Memastikan hitungan di web sama dengan model Python. Jalankan: npm test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { tebakKategori } from './src/model.ts'

const baca = (nama) => JSON.parse(readFileSync(new URL(nama, import.meta.url), 'utf8'))
const model = baca('./public/model.json')

for (const { teks, peluang } of baca('./contoh-uji.json')) {
  const hasil = tebakKategori(model, teks)
  if (peluang === null) {
    assert.equal(hasil, null, teks)
    continue
  }
  for (const h of hasil) {
    assert.ok(Math.abs(h.peluang - peluang[model.kelas.indexOf(h.kategori)]) < 0.001, `${teks}: ${h.kategori}`)
  }
}
console.log('Hitungan di web sama dengan model Python')

// Pembaca CSV untuk fitur Upload CSV
import { bacaJudulCsv } from './src/csv.ts'
assert.deepEqual(bacaJudulCsv('\uFEFFno,Judul\r\n1,"Harga BBM naik, warga antre"\r\n2,"Kata ""ajaib"" di film"\r\n3,\r\n'), [
  'Harga BBM naik, warga antre',
  'Kata "ajaib" di film',
])
assert.deepEqual(bacaJudulCsv('judul;sumber\nTimnas menang 2-0;kompas\n'), ['Timnas menang 2-0'])
assert.deepEqual(bacaJudulCsv('Timnas menang, lolos ke final\n\nHarga emas turun\n'), [
  'Timnas menang, lolos ke final',
  'Harga emas turun',
])
console.log('Pembaca CSV benar')
