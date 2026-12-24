// Membaca judul berita dari isi berkas CSV yang diunggah.

/** Memecah CSV menjadi baris dan sel. Tanda kutip "..." boleh berisi pemisah, baris baru, dan "" untuk satu kutip. */
function pecahCsv(isi: string, pemisah: string): string[][] {
  const baris: string[][] = [[]]
  let sel = ''
  let dalamKutip = false
  for (let i = 0; i < isi.length; i++) {
    const c = isi[i]
    if (dalamKutip) {
      if (c === '"' && isi[i + 1] === '"') sel += isi[i++]
      else if (c === '"') dalamKutip = false
      else sel += c
    } else if (c === '"') dalamKutip = true
    else if (c === pemisah) {
      baris.at(-1)!.push(sel)
      sel = ''
    } else if (c === '\n') {
      baris.at(-1)!.push(sel)
      sel = ''
      baris.push([])
    } else if (c !== '\r') sel += c
  }
  baris.at(-1)!.push(sel)
  return baris
}

/**
 * Daftar judul dari CSV. Jika baris pertama punya kolom "judul" (atau "title"), hanya kolom itu yang dibaca.
 * Jika tidak, setiap baris dianggap satu judul.
 */
export function bacaJudulCsv(isi: string): string[] {
  isi = isi.replace(/^\uFEFF/, '') // BOM dari Excel
  const barisPertama = isi.split('\n', 1)[0]
  // Excel berbahasa Indonesia menyimpan CSV dengan titik koma.
  const pemisah = barisPertama.split(';').length > barisPertama.split(',').length ? ';' : ','
  const baris = pecahCsv(isi, pemisah)
  const kolom = baris[0].findIndex((nama) => ['judul', 'title'].includes(nama.trim().toLowerCase()))
  const judul = kolom >= 0 ? baris.slice(1).map((sel) => sel[kolom] ?? '') : baris.map((sel) => sel.join(pemisah))
  return judul.map((j) => j.trim()).filter(Boolean)
}
