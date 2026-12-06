# Pasar Agen

Situs agentik terbuka untuk usaha kecil, dibangun sesuai
[Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).

Setiap usaha kecil punya **agen AI sendiri di situs sendiri**, tanpa platform perantara.
Agen belanja mana pun bisa menemukannya lewat **indeks terbuka**, bertanya langsung ke
agen toko, membandingkan penawaran, lalu pembeli memesan lewat **WhatsApp**.
Biaya model AI ditanggung pengunjung yang memakai agen (BYOK), jadi bagi penjual
biaya punya agen hampir nol: cukup file statis di hosting gratis.

## Isi repositori

| Folder | Isi |
| --- | --- |
| `profil/` | Satu file JSON per usaha: nama, menu, harga, wilayah antar, aturan, nomor WhatsApp |
| `kit/` | Generator dan template ketiga jenis situs |
| `kit/bangun.mjs` | Membangun semua situs dari profil dan `pasar.config.json` |
| `kit/jalankan.mjs` | Menjalankan kelima situs secara lokal dengan header yang sama dengan produksi |
| `sites/` | Hasil build: satu folder per situs, siap di-hosting |
| `tests/` | Uji aturan bisnis (Node) dan uji browser lintas situs (Playwright) |
| `vendor/agentify-website/` | Runtime browser dan skrip build resmi dari repositori agentic-web (Apache 2.0) |

Tiga jenis situs:

1. **Situs toko** (`sites/<slug>/`): halaman toko, keranjang, formulir pesanan WhatsApp, dan
   agennya sendiri. Lewat jembatan aksi, toko membagikan **bacaan menu** ke situs mana pun
   dan **jendela pesanan** hanya ke agen belanja yang diizinkan.
2. **Indeks terbuka** (`sites/indeks/`): daftar usaha dan alamat jaringan agennya, juga
   tersedia sebagai `registry.json` publik. Tidak ada peringkat berbayar.
3. **Agen belanja** (`sites/belanja/`): menerima permintaan seperti "50 nasi kotak Kamis
   depan, antar ke Gunungsitoli", mencari di indeks, bertanya ke agen tiap toko (setelah
   izin pengunjung), mengisi tabel penawaran, lalu meminta toko pilihan menyiapkan pesanan.

## Menjalankan secara lokal

Butuh Node.js 22 atau lebih baru.

```shell
node kit/bangun.mjs --mode local      # membangun kelima situs
node kit/jalankan.mjs                 # menjalankannya (Ctrl+C untuk berhenti)
```

Buka http://127.0.0.1:8080/ (agen belanja). Toko berjalan di `localhost:8091–8093` dan indeks di
`localhost:8090`. Nama host sengaja dibedakan (`127.0.0.1` dan `localhost`) supaya kunci AI
yang disimpan di agen belanja tidak terbawa ke situs toko.

Isi kunci API di **⚙ Pengaturan model AI**. Bawaannya Otari, tapi OpenRouter, OpenAI,
Google AI Studio, Groq dan Anthropic juga bisa. Pakai kunci dengan batas biaya kecil. Setelah
selesai, pilih **Delete setup** lalu tutup tab.

## Menguji

```shell
node --test "tests/*.test.mjs"        # 12 uji aturan toko dan pencarian indeks
npm install                           # sekali, untuk Playwright
node tests/browser-check.mjs          # 18 pemeriksaan di Chrome, situs harus sedang berjalan
```

Uji browser tidak butuh kunci AI. Yang diperiksa: kelima halaman dimuat dan asisten menyala;
formulir toko dan penolakan aturannya; dialog konfirmasi; bacaan `registry.json` lintas origin;
bacaan menu lewat jembatan ketiga toko; kartu izin; dan pesanan lewat jendela toko. Untuk
pesanan, chat hanya boleh menerima kode dan total, tanpa nama atau alamat. Alur dengan model
AI sungguhan perlu dicoba manual dengan kunci Anda.

## Mengubah data usaha

Edit `profil/nasi_kotak_lahewa.json`, lalu bangun ulang:

- `nama`: masih nama sementara. Ganti dengan nama usaha yang sebenarnya.
- `whatsapp`: nomor format internasional, misalnya `6281234567890`. Selama kosong, pesan
  tetap tersusun tapi tombol kirim tidak muncul.
- `menu`: tambah varian (misalnya ayam, ikan, rendang) beserta `isi` dan `harga`.
- `aturan.minimalPesan`, `aturan.pesanHariSebelumnya`, `aturan.ongkir`, `jamBuka.tutup`,
  `bisaDiambil`: selama kosong, agen menjawab "belum dicantumkan" dan tidak menebak.

Menambah usaha baru: buat `profil/<slug>.json`, tambahkan slug ke `toko` di `pasar.config.json`
beserta origin-nya, lalu bangun ulang. Agen belanja otomatis mendapat alat mitra untuk usaha itu.

## Hosting (Cloudflare Pages, gratis)

1. Isi origin `production` di `pasar.config.json` dengan alamat https tiap situs. Setiap situs
   butuh origin sendiri, misalnya satu proyek Pages per situs.
2. Jalankan `node kit/bangun.mjs --mode production`.
3. Unggah tiap folder `sites/<nama>/` sebagai proyek Pages, misalnya dengan
   `npx wrangler pages deploy sites/belanja --project-name pasar-agen-belanja`.
4. File `_headers` di setiap folder sudah mengatur CORS untuk file agen publik dan
   `registry.json`, serta kebijakan keamanan sandbox worker.

## Batasan yang perlu diketahui

- Situs ini tidak menerima pembayaran. Penjual mengirim info transfer lewat WhatsApp.
- Alat mitra agen belanja ditetapkan saat build. Usaha baru di indeks tetap muncul di hasil
  pencarian dengan tautan halamannya, tapi baru bisa ditanya setelah agen belanja dibangun ulang.
- Runtime membatasi 4 panggilan mitra per pesan pengunjung, jadi agen bertanya ke paling
  banyak 3 toko sekaligus.
- Teks panel pengaturan dan kartu izin berbahasa Inggris karena itu bawaan runtime resmi,
  yang sengaja tidak diubah.
- Aksi `write` pada runtime berjalan tanpa dialog. Hanya aksi `irreversible` (pesanan) yang
  meminta konfirmasi.
- Semua instruksi agen dan file jaringan bersifat publik.
