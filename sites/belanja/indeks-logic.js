// Search over the open index of small businesses that publish their own agent network.
// No DOM, so the page, the bridge and the shopping agent's site share one search.
// The order is alphabetical, with real businesses before samples: nobody can buy a rank.

/**
 * The open index's search.
 */
export class Indeks {
  /**
   * Keep the registry.
   *
   * :param registry: The registry object, with usaha (the listed businesses).
   */
  constructor(registry) {
    this.registry = registry;
  }

  /**
   * Normalize a place name, so "Kota Gunungsitoli" and "gunungsitoli" match.
   *
   * :param text: A place name.
   * :return: The lowercased name without "kota" or "kabupaten".
   */
  static place(text) {
    return String(text || "").toLowerCase().replace(/\b(kota|kabupaten|kab\.?)\s+/g, "").replace(/\s+/g, " ").trim();
  }

  /**
   * Find listed businesses by category, delivery area and free words.
   *
   * :param query: kategori (a category tag), wilayah (an area the business serves) and
   *   kata (words to find in the name, kind or description); each one optional.
   * :return: The matches, the total listed, and how the list is ordered.
   */
  cari(query = {}) {
    const kategori = String(query.kategori || "").toLowerCase().trim();
    const wilayah = Indeks.place(query.wilayah);
    const kata = String(query.kata || "").toLowerCase().split(/\s+/).filter(Boolean);
    const hasil = [];
    for (const usaha of this.registry.usaha) {
      if (kategori && !usaha.kategori.includes(kategori)) {
        continue;
      }
      if (wilayah) {
        const places = [...usaha.wilayahAntar, usaha.lokasi.kabupaten, usaha.lokasi.kecamatan].map(Indeks.place);
        if (!places.some((place) => place.includes(wilayah) || wilayah.includes(place))) {
          continue;
        }
      }
      const text = `${usaha.nama} ${usaha.jenis} ${usaha.deskripsi}`.toLowerCase();
      if (kata.length && !kata.every((word) => text.includes(word))) {
        continue;
      }
      hasil.push(Indeks.publicEntry(usaha));
    }
    hasil.sort((a, b) => (a.contoh === b.contoh ? a.nama.localeCompare(b.nama, "id") : (a.contoh ? 1 : -1)));
    return {
      hasil: hasil,
      jumlahTerdaftar: this.registry.usaha.length,
      urutan: "Alphabetical, real businesses before sample shops. This index sells no rankings.",
      kategoriTersedia: this.categories(),
    };
  }

  /**
   * List every category tag in the registry.
   *
   * :return: The tags, sorted.
   */
  categories() {
    const tags = new Set();
    for (const usaha of this.registry.usaha) {
      for (const tag of usaha.kategori) {
        tags.add(tag);
      }
    }
    return [...tags].sort();
  }

  /**
   * Give the public fields of one listing.
   *
   * :param usaha: A registry entry.
   * :return: The fields a caller may see.
   */
  static publicEntry(usaha) {
    return {
      nama: usaha.nama,
      jenis: usaha.jenis,
      jenisEn: usaha.jenisEn || null,
      lokasi: `${usaha.lokasi.kecamatan}, ${usaha.lokasi.kabupaten}`,
      wilayahAntar: usaha.wilayahAntar,
      deskripsi: usaha.deskripsi,
      deskripsiEn: usaha.deskripsiEn || null,
      halaman: usaha.halaman,
      jaringanAgen: usaha.jaringan,
      contoh: usaha.contoh,
    };
  }
}
