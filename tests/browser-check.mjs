// Browser check of the five local sites, with no AI key: pages load, the assistant boots,
// the shop's own form and confirmation dialog work, and the shopping agent's page reaches
// the shops through the runtime's real cross-site path (the hidden bridge frame for
// reads, and the shop's own window for the order).
//
// Serve the sites first (see README), then run:
//   node tests/browser-check.mjs [screenshot folder]
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const SHOTS = process.argv[2] || "screenshots";
await mkdir(SHOTS, {recursive: true});
const browser = await chromium.launch({channel: "chrome", headless: true});
const context = await browser.newContext({viewport: {width: 1280, height: 900}, locale: "id-ID", timezoneId: "Asia/Jakarta"});
const errors = [];
const watch = (page, name) => {
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/agent-manifest\.json|favicon|Failed to load resource/.test(msg.text())) {
      errors.push(`${name}: ${msg.text()}`);
    }
  });
  page.on("pageerror", (error) => errors.push(`${name}: ${error.message}`));
  page.on("response", (response) => {
    if (response.status() >= 400 && !/agent-manifest\.json|favicon/.test(response.url())) {
      errors.push(`${name}: ${response.status()} ${response.url()}`);
    }
  });
};
const results = [];
const ok = (label) => {
  results.push(label);
  console.log(`OK  ${label}`);
};

// 1. Every page loads and the assistant boots (it then waits for a key).
const sites = {
  belanja: "http://127.0.0.1:8080/",
  indeks: "http://localhost:8090/",
  lahewa: "http://localhost:8091/",
  melati: "http://localhost:8092/",
  ina: "http://localhost:8093/",
};
for (const [name, url] of Object.entries(sites)) {
  const page = await context.newPage();
  watch(page, name);
  await page.goto(url);
  await page.waitForFunction(() => !/Menyiapkan asisten/.test(document.querySelector("#assistant-status").textContent), null, {timeout: 15000});
  const status = await page.textContent("#assistant-status");
  assert.match(status, /butuh kunci API|dibayar oleh situs ini/);
  ok(`${name}: halaman dimuat, asisten menyala (${/dibayar/.test(status) ? "mode demo, tanpa kunci" : "menunggu kunci API"})`);
  await page.close();
}

// 2. The family shop's own page: add boxes, fill the form, get the WhatsApp message.
const shop = await context.newPage();
watch(shop, "lahewa");
await shop.goto(sites.lahewa);
await shop.waitForSelector("#menu-items .menu-item");
assert.equal(await shop.textContent("#shop-name"), "Nasi Kotak Lahewa");
await shop.fill("#qty-nasi_kotak", "30");
await shop.click("#menu-items button");
assert.match(await shop.textContent("#cart-total"), /Rp1\.050\.000 · 30 kotak/);
ok("toko: 30 kotak masuk keranjang, total Rp1.050.000");
await shop.screenshot({path: `${SHOTS}/1-toko-lahewa.png`, fullPage: false});
const nextThursday = await shop.evaluate(() => {
  const d = new Date();
  d.setDate(d.getDate() + ((4 - d.getDay() + 7) % 7 || 7) + 7);
  return d.toISOString().slice(0, 10);
});
await shop.fill("#order-tanggal", nextThursday);
await shop.fill("#order-jam", "08:30");
await shop.selectOption("#order-wilayah", "Kota Gunungsitoli");
await shop.fill("#order-alamat", "Aula Kantor Camat Gunungsitoli");
await shop.fill("#order-nama", "Ibu Ani");
await shop.click("#place-order");
assert.match(await shop.textContent("#order-error"), /mulai buka pukul 09:00/);
ok("toko: jam 08:30 ditolak dengan alasan toko (buka 09:00)");
await shop.fill("#order-jam", "12:00");
await shop.click("#place-order");
await shop.waitForSelector("#confirmation:not([hidden])");
const message = await shop.textContent("#confirm-message");
assert.match(message, /30 × Nasi kotak @ Rp35\.000 = Rp1\.050\.000/);
assert.match(message, /Diantar ke: Aula Kantor Camat Gunungsitoli \(Kota Gunungsitoli\)/);
assert.match(await shop.textContent("#confirm-note"), /Nomor WhatsApp toko belum diisi/);
assert.equal(await shop.isVisible("#confirm-whatsapp"), false);
ok("toko: pesan WhatsApp tersusun; tombol kirim menunggu nomor WhatsApp diisi");
await shop.locator("#confirmation").screenshot({path: `${SHOTS}/2-pesan-whatsapp.png`});

// 3. The assistant's read action and its confirmation dialog, without a model.
await shop.waitForFunction(() => window.__nsweb && window.__nsweb.engine, null, {timeout: 20000});
const state = await shop.evaluate(async () => {
  const {engine} = window.__nsweb;
  const scope = {base: engine.top.base, network: engine.top.network.name};
  for (const entry of engine.actions.catalog(scope)) {
    if (entry.name === "get_shop_state" && entry.effect === "read") {
      const plan = engine.actions.prepare({kind: "action", action: entry.ref, arguments: {}});
      return (await engine.actions.execute(plan, Boolean, "browser-check"))[0];
    }
  }
  return null;
});
assert.equal(state.status, "succeeded");
assert.equal(state.result.menu[0].harga, "Rp35.000");
assert.deepEqual(state.result.toko.wilayahAntar, ["Nias Utara", "Kota Gunungsitoli"]);
ok("toko: aksi baca get_shop_state berjalan lewat runtime");
const version = state.result.keranjang.version;
const decided = shop.evaluate(([date, v]) => window.__nsweb.engine.onActionConfirm([{
  action: "send_whatsapp_order", description: "", origin: location.origin, effect: "irreversible",
  arguments: {tanggal: date, jam: "12:00", cara: "antar", wilayah: "Kota Gunungsitoli", alamat: "Aula Kantor Camat", nama: "Ibu Ani", expectedVersion: v},
}]), [nextThursday, version]);
await shop.waitForSelector("dialog.assistant-review[open]");
const dialogText = await shop.textContent("dialog.assistant-review");
assert.match(dialogText, /Siapkan pesanan WhatsApp ini\?/);
assert.match(dialogText, /30 × Nasi kotak \(Rp1\.050\.000\)/);
await shop.locator("dialog.assistant-review").screenshot({path: `${SHOTS}/3-dialog-konfirmasi.png`});
await shop.click("dialog.assistant-review .assistant-decline");
assert.equal(await decided, false);
ok("toko: dialog konfirmasi menampilkan rincian dari aturan toko; menolak = tidak terjadi apa-apa");
const refused = await shop.evaluate(([date, v]) => window.__nsweb.engine.onActionConfirm([{
  action: "send_whatsapp_order", description: "", origin: location.origin, effect: "irreversible",
  arguments: {tanggal: date, cara: "antar", wilayah: "Medan", alamat: "Jl. X", nama: "Ani", expectedVersion: v},
}]).then(() => "opened", (error) => error.message), [nextThursday, version]);
assert.match(refused, /mengantar ke: Nias Utara, Kota Gunungsitoli/);
ok("toko: permintaan di luar wilayah antar ditolak sebelum dialog dibuka");

// 4. The shopping agent: find shops, reach the shops' bridges, show offers.
const buyer = await context.newPage();
watch(buyer, "belanja");
await buyer.goto(sites.belanja);
await buyer.waitForFunction(() => window.__nsweb && window.__nsweb.engine);
const found = await buyer.evaluate(async () => {
  const {App} = await import("./belanja.js");
  return App.page.findShops({kategori: "nasi-kotak", wilayah: "Gunungsitoli"});
});
assert.match(found.sumber, /the open index/);
assert.deepEqual(found.hasil.map((s) => s.alatMitra), ["nasi_kotak_lahewa", "contoh_dapur_ina", "contoh_katering_melati"]);
ok("belanja: find_shops membaca registry.json dari indeks (lintas origin): 3 toko, toko nyata lebih dulu");
const nias = await buyer.evaluate(async () => {
  const {App} = await import("./belanja.js");
  return (await App.page.findShops({wilayah: "Nias Utara"})).hasil.map((s) => s.nama);
});
assert.deepEqual(nias, ["Nasi Kotak Lahewa", "Dapur Ina (contoh)"]);
ok("belanja: filter wilayah Nias Utara mengecualikan toko yang hanya antar di Gunungsitoli");

const remote = await buyer.evaluate(async () => {
  const {ActionBridgeClient} = await import("./runtime/action-transport.js");
  const out = {};
  for (const [name, port] of [["nasi_kotak_lahewa", 8091], ["contoh_katering_melati", 8092], ["contoh_dapur_ina", 8093]]) {
    const client = new ActionBridgeClient(`http://localhost:${port}/bridge/action-bridge.html`, name);
    await client.connect();
    const catalog = await client.request("catalog");
    const read = await client.request("execute", {name: "get_shop_state", args: {}, requestId: `check-${port}`});
    client.dispose();
    out[name] = {actions: catalog.map((a) => `${a.name}:${a.effect}`), menu: read.menu.map((m) => `${m.nama} ${m.harga}`), minimal: read.toko.minimalPesan};
  }
  return out;
});
assert.deepEqual(remote.nasi_kotak_lahewa.actions, ["get_shop_state:read", "order_via_whatsapp:irreversible"]);
assert.deepEqual(remote.contoh_katering_melati.menu, ["Nasi kotak ayam goreng Rp30.000", "Nasi kotak ikan bakar Rp38.000"]);
assert.equal(remote.contoh_dapur_ina.minimal, "10 kotak per pesanan");
ok("belanja → toko: tiap toko membagikan bacaan menu dan jendela pesanan lewat jembatannya");

await buyer.evaluate(async () => {
  const {App} = await import("./belanja.js");
  App.page.saveOffers({
    permintaan: "50 nasi kotak, Kamis depan pukul 12.00, antar ke Gunungsitoli",
    penawaran: [
      {toko: "Nasi Kotak Lahewa", halaman: "http://localhost:8091/", menu: "Nasi kotak", hargaSatuan: "Rp35.000 (perkiraan)", perkiraanTotal: "Rp1.750.000", bisaTanggalItu: "Bisa (tidak ada aturan pesan lebih awal)", syarat: "Minimal pesan: tidak disebut; bayar transfer", ongkir: "Antar ke Kota Gunungsitoli; ongkir tidak disebut"},
      {toko: "Dapur Ina (contoh)", halaman: "http://localhost:8093/", menu: "Ayam bumbu / rendang", hargaSatuan: "Rp33.000 / Rp40.000", perkiraanTotal: "Rp1.650.000 (ayam bumbu)", bisaTanggalItu: "Bisa (pesan 2 hari sebelumnya)", syarat: "Minimal 10 kotak; transfer", ongkir: "Rp25.000 ke Gunungsitoli"},
      {toko: "Katering Melati (contoh)", halaman: "http://localhost:8092/", menu: "Ayam goreng / ikan bakar", hargaSatuan: "Rp30.000 / Rp38.000", perkiraanTotal: "Rp1.500.000 (ayam goreng)", bisaTanggalItu: "Bisa (pesan 1 hari sebelumnya)", syarat: "Minimal 20 kotak; transfer atau tunai", ongkir: "Gratis untuk 30 kotak ke atas"},
    ],
  });
});
await buyer.locator("#penawaran").screenshot({path: `${SHOTS}/4-tabel-penawaran.png`});
ok("belanja: tabel penawaran diisi lewat operasi halaman (sama dengan aksi save_offers)");

// The consent card the runtime shows before contacting a shop.
const consent = buyer.evaluate(() => window.__nsweb.engine.onConsent({
  kind: "network", peerLabel: "Nasi Kotak Lahewa", peerOrigin: "localhost:8091",
  requestText: "50 nasi kotak, Kamis 17 Desember 2026 pukul 12.00, antar ke Kota Gunungsitoli. Menu, harga, minimal pesan, ongkir?",
  est: {totalTokens: 200, costText: null},
}));
await buyer.waitForSelector("#ns-msgs .ns-consent");
await buyer.locator("#ns-msgs .ns-consent").screenshot({path: `${SHOTS}/5-kartu-izin.png`});
await buyer.click("#ns-msgs .ns-consent-actions button:has-text('Decline')").catch(async () => {
  await buyer.locator("#ns-msgs .ns-consent-actions button").last().click();
});
assert.equal(await consent, "decline");
ok("belanja: kartu izin muncul sebelum toko dihubungi; menolak = tidak ada yang dikirim");

// 5. The order through the shop's own window, from the shopping agent's page.
const popupPromise = context.waitForEvent("page");
const orderPromise = buyer.evaluate(async (date) => {
  const {ActionBridgeClient} = await import("./runtime/action-transport.js");
  const client = new ActionBridgeClient("http://localhost:8093/bridge/action-bridge.html", "Dapur Ina");
  await client.connect(true);
  try {
    return await client.request("execute", {name: "order_via_whatsapp", requestId: "check-order", args: {
      items: [{id: "ayam_bumbu", jumlah: 50}], tanggal: date, jam: "12:00", cara: "antar", wilayah: "Kota Gunungsitoli",
    }});
  } finally {
    client.dispose();
  }
}, nextThursday);
// The runtime asks in the chat before it opens another site's window.
await buyer.waitForSelector("#ns-msgs .ns-action-window button[data-d=open]");
await buyer.locator("#ns-msgs .ns-action-window").screenshot({path: `${SHOTS}/6a-chat-minta-buka-jendela.png`});
await buyer.click("#ns-msgs .ns-action-window button[data-d=open]");
const popup = await popupPromise;
watch(popup, "jendela-ina");
await popup.waitForSelector("form #w-nama");
assert.match(await popup.textContent("main"), /Asisten di 127\.0\.0\.1:8080 meminta toko ini/);
assert.match(await popup.textContent("main"), /50 × Nasi kotak ayam bumbu/);
await popup.fill("#w-nama", "Ibu Ani");
await popup.fill("#w-alamat", "Aula Kantor Camat Gunungsitoli");
await popup.screenshot({path: `${SHOTS}/6b-jendela-pesanan-toko.png`});
await popup.click("form button[type=submit]");
await popup.waitForSelector("pre.message");
assert.match(await popup.textContent("pre.message"), /Nama: Ibu Ani/);
await popup.click("text=Selesai, kembali ke chat");
const receipt = await orderPromise;
assert.equal(receipt.ok, true);
assert.match(receipt.kode, /^PSN-/);
assert.equal(receipt.total, "Rp1.650.000");
assert.equal(JSON.stringify(receipt).includes("Ibu Ani"), false);
assert.equal(JSON.stringify(receipt).includes("Aula"), false);
ok("belanja → jendela toko: pesanan dibuat di jendela toko; chat hanya menerima kode & total, tanpa nama/alamat");

const tooEarly = await buyer.evaluate(async () => {
  const {ActionBridgeClient} = await import("./runtime/action-transport.js");
  const client = new ActionBridgeClient("http://localhost:8093/bridge/action-bridge.html", "Dapur Ina");
  const connecting = client.connect(true);
  document.querySelector("#ns-msgs .ns-action-window:last-child button[data-d=open]")?.click();
  await connecting;
  const today = new Date().toISOString().slice(0, 10);
  try {
    return await client.request("execute", {name: "order_via_whatsapp", requestId: "check-early", args: {
      items: [{id: "rendang", jumlah: 5}], tanggal: today, cara: "ambil",
    }});
  } finally {
    client.dispose();
  }
});
assert.equal(tooEarly.ok, false);
assert.match(tooEarly.reason, /Pesanan minimal 10 kotak|paling lambat 2 hari/);
ok(`belanja → toko: aturan toko menolak permintaan yang tidak memenuhi syarat ("${tooEarly.reason}")`);

// 6. English: the switch changes the page, the rules answer in English, and the
// seller's WhatsApp message stays in Indonesian.
const english = await context.newPage();
watch(english, "lahewa-en");
await english.goto(`${sites.lahewa}?lang=en`);
await english.waitForSelector("#menu-items .menu-item");
assert.equal(await english.getAttribute("html", "lang"), "en");
assert.equal(await english.textContent("#cart-heading"), "Your order");
assert.match(await english.textContent("#menu-items"), /Boxed meal/);
assert.match(await english.textContent("#shop-facts"), /Delivery areas/);
assert.match(await english.textContent("#shop-facts"), /Not stated/);
await english.fill("#qty-nasi_kotak", "10");
await english.click("#menu-items button");
await english.fill("#order-tanggal", nextThursday);
await english.fill("#order-jam", "07:00");
await english.fill("#order-alamat", "Aula Kantor Camat");
await english.fill("#order-nama", "Ani");
await english.click("#place-order");
assert.match(await english.textContent("#order-error"), /The shop opens at 09:00/);
await english.fill("#order-jam", "12:00");
await english.click("#place-order");
await english.waitForSelector("#confirmation:not([hidden])");
assert.match(await english.textContent("#confirm-message"), /Halo Nasi Kotak Lahewa, saya mau pesan/);
assert.match(await english.textContent("#confirm-message"), /10 × Nasi kotak @ Rp35\.000/);
assert.match(await english.textContent("#confirm-note"), /WhatsApp number is not filled in/);
assert.equal(await english.isVisible("#confirm-whatsapp"), false);
ok("en: halaman toko berbahasa Inggris, aturan menolak dalam bahasa Inggris, pesan ke penjual tetap bahasa Indonesia");
await english.screenshot({path: `${SHOTS}/7-toko-english.png`, fullPage: false});
await english.click("#lang-toggle button[data-lang=id]");
assert.equal(await english.textContent("#cart-heading"), "Pesanan Anda");
assert.match(await english.textContent("#menu-items"), /Nasi kotak/);
ok("en → id: tombol bahasa mengganti halaman tanpa memuat ulang, keranjang tetap");
assert.match(await english.textContent("#cart-total"), /10 kotak/);
const buyerEn = await context.newPage();
watch(buyerEn, "belanja-en");
await buyerEn.goto(`${sites.belanja}?lang=en`);
assert.equal(await buyerEn.textContent("#assistant-heading"), "What do you need?");
assert.match(await buyerEn.textContent("#partners"), /sample/);
const indexEn = await context.newPage();
watch(indexEn, "indeks-en");
await indexEn.goto(`${sites.indeks}?lang=en`);
await indexEn.waitForSelector("#results li");
assert.match(await indexEn.textContent("#results"), /Boxed meals · Lahewa, Nias Utara · delivers to/);
ok("en: agen pembeli dan indeks berbahasa Inggris");

// 7. The no-code sign-up form makes a profile in the generator's format.
const joinContext = await browser.newContext({locale: "en-US", viewport: {width: 1100, height: 900}});
const p = await joinContext.newPage();
watch(p, "daftar");
await p.goto(`${sites.indeks}daftar.html`);
assert.equal(await p.textContent("h1"), "List your business");
await p.click("button[type=submit]");
assert.match(await p.textContent("#join-error"), /Fill in business name/);
await p.fill("#j-nama", "Kopi Ama Lahewa");
await p.fill("#j-kategori", "Kopi bubuk");
await p.fill("#j-deskripsi", "Kopi bubuk Nias.");
await p.fill("#j-kecamatan", "Lahewa"); await p.fill("#j-kabupaten", "Nias Utara"); await p.fill("#j-provinsi", "Sumatera Utara");
await p.fill("#j-whatsapp", "0812"); await p.fill("#j-buka", "08:00");
await p.fill("#j-wilayah", "Nias Utara, Kota Gunungsitoli"); await p.fill("#j-pembayaran", "Transfer bank");
await p.click("button[type=submit]");
assert.match(await p.textContent("#join-error"), /must start with 62/);
await p.fill("#j-whatsapp", "6281234567890");
await p.click("button[type=submit]");
assert.match(await p.textContent("#join-error"), /Fill in item name/);
const first = p.locator("#menu-entries .menu-entry").first();
await first.locator("input[data-field=nama]").fill("Kopi robusta 250 g");
await first.locator("input[data-field=harga]").fill("40000");
await p.click("#add-item");
await p.locator("#menu-entries .menu-entry").nth(1).locator("input[data-field=nama]").fill("Kopi arabika 250 g");
await p.locator("#menu-entries .menu-entry").nth(1).locator("input[data-field=harga]").fill("55000");
await p.fill("#j-minimal", "0");
await p.click("button[type=submit]");
assert.match(await p.textContent("#join-error"), /whole number of 1 or more/);
await p.fill("#j-minimal", "2");
await p.click("button[type=submit]");
await p.waitForSelector("#join-result:not([hidden])");
const json = JSON.parse(await p.textContent("#join-json"));
assert.equal(json.slug, "kopi_ama_lahewa");
assert.deepEqual(json.wilayahAntar, ["Nias Utara", "Kota Gunungsitoli"]);
assert.equal(json.menu.length, 2);
assert.equal(json.menu[1].harga, 55000);
assert.equal(json.aturan.minimalPesan, 2);
const href = await p.getAttribute("#join-submit", "href");
assert.ok(href.startsWith("https://github.com/bills1912/market-open-agentic-web/issues/new?title="));
await p.screenshot({path: `${SHOTS}/8-daftar.png`, fullPage: true});
await p.click("#lang-toggle button[data-lang=id]");
assert.equal(await p.textContent("h1"), "Daftarkan usaha Anda");
ok("daftar: formulir tanpa kode memeriksa isian dan membuat profil siap dibangun");

await browser.close();
assert.deepEqual(errors, [], `Console errors:\n${errors.join("\n")}`);
console.log(`\nSemua ${results.length} pemeriksaan lolos, tanpa error di console.`);
