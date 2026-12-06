// Tests of the shop rules (toko-logic.js) and the index search (indeks-logic.js),
// against the real profiles. Run from the repository root:
//   node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Toko } from "../kit/toko-template/toko-logic.js";
import { Indeks } from "../kit/indeks-template/indeks-logic.js";

const load = async (slug) => JSON.parse(await readFile(new URL(`../profil/${slug}.json`, import.meta.url), "utf8"));
const lahewa = new Toko(await load("nasi_kotak_lahewa"));
const melati = new Toko(await load("contoh_katering_melati"));
const ina = new Toko(await load("contoh_dapur_ina"));
// Sunday 6 December 2026, 15:00 WIB (08:00 UTC).
const NOW = new Date("2026-12-06T08:00:00Z");

test("today is worked out in WIB, with its Indonesian weekday", () => {
  const today = lahewa.hariIni(NOW);
  assert.equal(today.tanggal, "2026-12-06");
  assert.equal(today.label, "Minggu, 6 Desember 2026");
  assert.equal(today.jam, "15:00");
  // 23:30 WIB is still the same day, though it is 16:30 UTC.
  assert.equal(lahewa.hariIni(new Date("2026-12-06T16:30:00Z")).tanggal, "2026-12-06");
  // 00:30 WIB on Monday is Sunday 17:30 UTC.
  assert.equal(lahewa.hariIni(new Date("2026-12-06T17:30:00Z")).tanggal, "2026-12-07");
});

test("rupiah amounts are formatted as the page shows them", () => {
  assert.equal(Toko.rupiah(35000), "Rp35.000");
  assert.equal(Toko.rupiah(1750000), "Rp1.750.000");
});

test("an order for Lahewa prices every line and totals by hand", () => {
  const check = lahewa.checkOrder({
    items: [{id: "nasi_kotak", jumlah: 50}], tanggal: "2026-12-10", jam: "12:00",
    cara: "antar", wilayah: "Kota Gunungsitoli", alamat: "  Kantor Camat, Jl. Diponegoro  ", nama: "  Bapak Budi ",
  }, {perluDataPribadi: true}, NOW);
  assert.equal(check.ok, true);
  assert.equal(check.total, 50 * 35000);
  assert.equal(check.totalTeks, "Rp1.750.000");
  assert.equal(check.kotak, 50);
  assert.equal(check.tanggalLabel, "Kamis, 10 Desember 2026");
  assert.equal(check.nama, "Bapak Budi");
  assert.equal(check.alamat, "Kantor Camat, Jl. Diponegoro");
});

test("Lahewa refuses pickup, a past date, an early hour and an area it does not serve", () => {
  const base = {items: [{id: "nasi_kotak", jumlah: 5}], tanggal: "2026-12-10", cara: "antar", wilayah: "Nias Utara", alamat: "Desa Lahewa", nama: "Ani"};
  assert.equal(lahewa.checkOrder({...base, cara: "ambil"}, undefined, NOW).field, "cara");
  assert.equal(lahewa.checkOrder({...base, tanggal: "2026-12-05"}, undefined, NOW).field, "tanggal");
  assert.equal(lahewa.checkOrder({...base, tanggal: "2026-02-30"}, undefined, NOW).field, "tanggal");
  assert.equal(lahewa.checkOrder({...base, jam: "08:59"}, undefined, NOW).field, "jam");
  assert.equal(lahewa.checkOrder({...base, jam: "09:00"}, undefined, NOW).ok, true);
  assert.equal(lahewa.checkOrder({...base, jam: "9:00"}, undefined, NOW).field, "jam");
  assert.equal(lahewa.checkOrder({...base, wilayah: "Medan"}, undefined, NOW).field, "wilayah");
  // Today is allowed: Lahewa set no lead time.
  assert.equal(lahewa.checkOrder({...base, tanggal: "2026-12-06"}, undefined, NOW).ok, true);
});

test("personal details are needed on the shop's page but not in another site's request", () => {
  const request = {items: [{id: "nasi_kotak", jumlah: 5}], tanggal: "2026-12-10", cara: "antar", wilayah: "Nias Utara"};
  assert.equal(lahewa.checkOrder(request, undefined, NOW).field, "nama");
  const fromAgent = lahewa.checkOrder(request, {perluDataPribadi: false}, NOW);
  assert.equal(fromAgent.ok, true);
  assert.equal(fromAgent.nama, undefined);
  assert.equal(lahewa.checkOrder({...request, nama: "Ani", alamat: "abc"}, undefined, NOW).field, "alamat");
});

test("Melati's minimum order, lead time and closing time", () => {
  const base = {items: [{id: "ayam_goreng", jumlah: 20}], tanggal: "2026-12-07", cara: "ambil", nama: "Ani"};
  assert.equal(melati.checkOrder(base, undefined, NOW).ok, true);
  assert.match(melati.checkOrder({...base, items: [{id: "ayam_goreng", jumlah: 19}]}, undefined, NOW).reason, /minimal 20/);
  // The minimum counts every line together.
  assert.equal(melati.checkOrder({...base, items: [{id: "ayam_goreng", jumlah: 10}, {id: "ikan_bakar", jumlah: 10}]}, undefined, NOW).ok, true);
  assert.equal(melati.checkOrder({...base, tanggal: "2026-12-06"}, undefined, NOW).field, "tanggal");
  assert.equal(melati.checkOrder({...base, jam: "18:00"}, undefined, NOW).ok, true);
  assert.equal(melati.checkOrder({...base, jam: "18:01"}, undefined, NOW).field, "jam");
  assert.equal(melati.checkOrder({...base, cara: "antar", wilayah: "Nias Utara", alamat: "Desa X"}, undefined, NOW).field, "wilayah");
});

test("Dapur Ina needs two days' notice and sums mixed menus", () => {
  const base = {items: [{id: "ayam_bumbu", jumlah: 6}, {id: "rendang", jumlah: 4}], tanggal: "2026-12-08", cara: "antar", wilayah: "Kota Gunungsitoli", alamat: "Jl. Sirao", nama: "Ani"};
  const ok = ina.checkOrder(base, undefined, NOW);
  assert.equal(ok.ok, true);
  assert.equal(ok.total, 6 * 33000 + 4 * 40000);
  assert.equal(ina.checkOrder({...base, tanggal: "2026-12-07"}, undefined, NOW).field, "tanggal");
});

test("bad lines are refused", () => {
  const base = {tanggal: "2026-12-10", cara: "antar", wilayah: "Nias Utara", alamat: "Desa Lahewa", nama: "Ani"};
  assert.equal(lahewa.checkOrder({...base, items: []}, undefined, NOW).field, "items");
  assert.equal(lahewa.checkOrder({...base, items: [{id: "rendang", jumlah: 1}]}, undefined, NOW).field, "items");
  assert.equal(lahewa.checkOrder({...base, items: [{id: "nasi_kotak", jumlah: 0}]}, undefined, NOW).field, "items");
  assert.equal(lahewa.checkOrder({...base, items: [{id: "nasi_kotak", jumlah: 1}, {id: "nasi_kotak", jumlah: 1}]}, undefined, NOW).field, "items");
});

test("no WhatsApp link without a real number, and never for a sample shop", () => {
  const order = lahewa.checkOrder({items: [{id: "nasi_kotak", jumlah: 2}], tanggal: "2026-12-10", cara: "antar", wilayah: "Nias Utara", alamat: "Desa Lahewa", nama: "Ani", catatan: "Tanpa sambal"}, undefined, NOW);
  const none = lahewa.pesanWhatsApp(order, "PSN-TEST");
  assert.equal(none.url, null);
  assert.match(none.alasan, /belum diisi/);
  assert.match(none.teks, /PSN-TEST/);
  assert.match(none.teks, /Catatan: Tanpa sambal/);
  const withNumber = new Toko({...lahewa.profil, whatsapp: "+62 812-3456-7890"}).pesanWhatsApp(order, "PSN-TEST");
  assert.ok(withNumber.url.startsWith("https://wa.me/6281234567890?text="));
  assert.equal(decodeURIComponent(withNumber.url.split("text=")[1]), withNumber.teks);
  const sample = new Toko({...melati.profil, whatsapp: "6281234567890"});
  assert.equal(sample.pesanWhatsApp(order, "PSN-TEST").url, null);
});

test("facts the owner has not set are reported as not stated", () => {
  const fakta = lahewa.fakta();
  assert.match(fakta.minimalPesan, /Belum dicantumkan/);
  assert.match(fakta.ongkosKirim, /Belum dicantumkan/);
  assert.match(fakta.jamBuka, /jam tutup belum dicantumkan/);
  assert.equal(melati.fakta().minimalPesan, "20 kotak per pesanan");
});

test("order codes look alike and differ", () => {
  const codes = new Set();
  for (let i = 0; i < 50; i += 1) {
    const code = Toko.kodeBaru();
    assert.match(code, /^PSN-[A-Z2-9]{4}$/);
    codes.add(code);
  }
  assert.ok(codes.size > 45);
});

test("the index search filters by area and category, real shops first", () => {
  const registry = {usaha: [
    {nama: "Nasi Kotak Lahewa", jenis: "Nasi kotak", kategori: ["nasi-kotak"], lokasi: {kecamatan: "Lahewa", kabupaten: "Nias Utara"}, wilayahAntar: ["Nias Utara", "Kota Gunungsitoli"], deskripsi: "", halaman: "a", jaringan: "a/x", contoh: false},
    {nama: "Katering Melati (contoh)", jenis: "Nasi kotak", kategori: ["nasi-kotak"], lokasi: {kecamatan: "Gunungsitoli", kabupaten: "Kota Gunungsitoli"}, wilayahAntar: ["Kota Gunungsitoli"], deskripsi: "", halaman: "b", jaringan: "b/y", contoh: true},
    {nama: "Bengkel Ama", jenis: "Bengkel", kategori: ["bengkel"], lokasi: {kecamatan: "Lahewa", kabupaten: "Nias Utara"}, wilayahAntar: ["Nias Utara"], deskripsi: "Servis motor", halaman: "c", jaringan: "c/z", contoh: false},
  ]};
  const indeks = new Indeks(registry);
  assert.deepEqual(indeks.cari({wilayah: "gunungsitoli"}).hasil.map((r) => r.nama), ["Nasi Kotak Lahewa", "Katering Melati (contoh)"]);
  assert.deepEqual(indeks.cari({kategori: "nasi-kotak", wilayah: "Nias Utara"}).hasil.map((r) => r.nama), ["Nasi Kotak Lahewa"]);
  assert.deepEqual(indeks.cari({kata: "motor"}).hasil.map((r) => r.nama), ["Bengkel Ama"]);
  assert.equal(indeks.cari({}).jumlahTerdaftar, 3);
  assert.deepEqual(indeks.categories(), ["bengkel", "nasi-kotak"]);
});
