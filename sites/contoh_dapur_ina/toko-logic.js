// Business rules of one small shop, with no DOM, so the page, the bridge window and the
// tests share one set of rules. Every value comes from profil.js, which the kit's
// generator writes from the shop owner's profile. Nothing here is specific to one shop.
//
// Operations refuse bad input by returning {ok: false, reason, field} and change nothing.
// Reasons and facts follow the page's language (Indonesian or English). The WhatsApp
// message to the seller is always in Indonesian, the seller's language.

/**
 * The rules' messages in each language. {name} marks a value filled in.
 */
const MESSAGES = {
  id: {
    noItems: "Belum ada menu yang dipilih.",
    unknownItem: "Menu \"{id}\" tidak ada di toko ini.",
    onceEach: "Setiap menu cukup ditulis sekali.",
    qtyRange: "Jumlah setiap menu harus angka bulat 1 sampai 1000.",
    minOrder: "Pesanan minimal {min} kotak. Sekarang {total} kotak.",
    dateFormat: "Tanggal harus berbentuk YYYY-MM-DD, misalnya 2026-12-10.",
    datePast: "Tanggal {date} sudah lewat. Hari ini {today}.",
    leadTime: "Pesanan harus masuk paling lambat {lead} hari sebelumnya. Tanggal paling cepat: {earliest}.",
    timeFormat: "Jam harus berbentuk HH:MM, misalnya 12:00.",
    opensAt: "Toko mulai buka pukul {time}.",
    closesAt: "Toko tutup pukul {time}.",
    chooseMethod: "Pilih diantar atau diambil sendiri.",
    noPickup: "Toko ini belum mencantumkan layanan ambil sendiri. Pilih diantar.",
    areas: "Toko ini mengantar ke: {areas}.",
    name: "Tulis nama pemesan (2–80 huruf).",
    address: "Tulis alamat antar yang jelas (5–300 huruf).",
    notStated: "Belum dicantumkan; tanyakan ke penjual lewat WhatsApp setelah memesan.",
    hours: "Buka mulai {open}; jam tutup belum dicantumkan.",
    minOrderValue: "{n} kotak per pesanan",
    leadValue: "{n} hari sebelum tanggal acara",
    howToOrder: "Pesanan dikirim ke penjual lewat WhatsApp. Penjual membalas untuk memastikan pesanan dan memberi nomor rekening untuk transfer. Situs ini tidak menerima pembayaran.",
    contents: "Isi menu belum dicantumkan",
  },
  en: {
    noItems: "No menu item is chosen yet.",
    unknownItem: "This shop has no menu item \"{id}\".",
    onceEach: "List each menu item once.",
    qtyRange: "Each quantity must be a whole number from 1 to 1000.",
    minOrder: "The minimum order is {min} boxes. This order has {total}.",
    dateFormat: "Write the date as YYYY-MM-DD, such as 2026-12-10.",
    datePast: "{date} has already passed. Today is {today}.",
    leadTime: "Orders must come in at least {lead} days ahead. The earliest date is {earliest}.",
    timeFormat: "Write the time as HH:MM, such as 12:00.",
    opensAt: "The shop opens at {time}.",
    closesAt: "The shop closes at {time}.",
    chooseMethod: "Choose delivery or pickup.",
    noPickup: "This shop has not listed pickup. Choose delivery.",
    areas: "This shop delivers to: {areas}.",
    name: "Write the name for the order (2–80 letters).",
    address: "Write a clear delivery address (5–300 letters).",
    notStated: "Not stated; ask the seller on WhatsApp after ordering.",
    hours: "Opens from {open}; closing time not stated.",
    minOrderValue: "{n} boxes per order",
    leadValue: "{n} days before the event",
    howToOrder: "Orders go to the seller through WhatsApp. The seller replies to confirm the order and gives bank details for a transfer. This site takes no payment.",
    contents: "Contents not listed",
  },
};

/**
 * The shop: its menu, its facts and the checks an order must pass.
 */
export class Toko {
  /**
   * Keep the shop's profile and how to find the current language.
   *
   * :param profil: The profile object from profil.js.
   * :param lang: A function that gives "id" or "en"; Indonesian by default.
   */
  constructor(profil, lang = () => "id") {
    this.profil = profil;
    this.lang = lang;
  }

  /**
   * Give one message in the current language, with its values filled in.
   *
   * :param key: The message key.
   * :param values: The values for its {name} marks.
   * :return: The message.
   */
  msg(key, values = {}) {
    const table = MESSAGES[this.lang()] || MESSAGES.id;
    return (table[key] || MESSAGES.id[key]).replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  }

  /**
   * Give a profile field in the current language: its English twin (field + "En")
   * when the page is in English and the owner wrote one, otherwise the field itself.
   *
   * :param object: The profile or a menu item.
   * :param field: The field name.
   * :return: The value.
   */
  loc(object, field) {
    if (this.lang() === "en" && object[`${field}En`]) {
      return object[`${field}En`];
    }
    return object[field];
  }

  /**
   * Format an amount in rupiah, as the page shows it, such as "Rp35.000".
   *
   * :param amount: The amount in whole rupiah.
   * :return: The formatted amount.
   */
  static rupiah(amount) {
    return "Rp" + Math.round(amount).toLocaleString("id-ID");
  }

  /**
   * Work out today's date and the time now in the shop's time zone, so a page left open
   * past midnight still gives the right day.
   *
   * :param now: The moment to use; the current time by default.
   * :return: Today as YYYY-MM-DD, with its weekday, and the time as HH:MM.
   */
  hariIni(now = new Date()) {
    const zone = this.profil.zonaWaktu || "Asia/Jakarta";
    const parts = {};
    const format = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    for (const part of format.formatToParts(now)) {
      parts[part.type] = part.value;
    }
    const tanggal = `${parts.year}-${parts.month}-${parts.day}`;
    return {
      tanggal: tanggal,
      label: Toko.labelTanggal(tanggal, this.lang()),
      jam: `${parts.hour}:${parts.minute}`,
      zonaWaktu: zone,
    };
  }

  /**
   * Give a date with its weekday, such as "Kamis, 10 Desember 2026" or
   * "Thursday, 10 December 2026".
   *
   * :param tanggal: The date as YYYY-MM-DD.
   * :param lang: "id" or "en"; Indonesian by default.
   * :return: The readable date.
   */
  static labelTanggal(tanggal, lang = "id") {
    const [year, month, day] = tanggal.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day, 12));
    return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "id-ID", {
      timeZone: "UTC",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  }

  /**
   * List the menu ids, for the actions' enums.
   *
   * :return: The ids.
   */
  menuIds() {
    return this.profil.menu.map(Toko.idOf);
  }

  /**
   * Give one item's id.
   *
   * :param item: A menu item.
   * :return: Its id.
   */
  static idOf(item) {
    return item.id;
  }

  /**
   * Find a menu item by id.
   *
   * :param id: The item id.
   * :return: The item, or undefined.
   */
  item(id) {
    return this.profil.menu.find((entry) => entry.id === id);
  }

  /**
   * Give the menu as plain data, in the current language, with prices as the page shows
   * them.
   *
   * :return: One entry per item.
   */
  menuState() {
    const menu = [];
    for (const item of this.profil.menu) {
      menu.push({
        id: item.id,
        nama: this.loc(item, "nama"),
        porsi: this.loc(item, "porsi"),
        isi: this.loc(item, "isi") || this.msg("contents"),
        harga: Toko.rupiah(item.harga),
        hargaAngka: item.harga,
      });
    }
    return menu;
  }

  /**
   * Give the shop's public facts: where it is, when it opens, where it delivers, how to
   * pay, its order rules and what it has not stated yet. A rule the owner has not set is
   * reported as not stated, so the assistant never guesses it.
   *
   * :return: The facts as plain data.
   */
  fakta() {
    const p = this.profil;
    const aturan = p.aturan || {};
    const belum = this.msg("notStated");
    return {
      nama: p.nama,
      jenisUsaha: this.loc(p, "kategori"),
      deskripsi: this.loc(p, "deskripsi"),
      lokasi: `${p.lokasi.kecamatan}, ${p.lokasi.kabupaten}, ${p.lokasi.provinsi}`,
      jamBuka: p.jamBuka.tutup ? `${p.jamBuka.buka}–${p.jamBuka.tutup}` : this.msg("hours", {open: p.jamBuka.buka}),
      wilayahAntar: p.wilayahAntar,
      bisaDiambilSendiri: Boolean(p.bisaDiambil),
      pembayaran: this.loc(p, "pembayaran"),
      catatanHarga: this.loc(p, "catatanHarga") || null,
      minimalPesan: aturan.minimalPesan ? this.msg("minOrderValue", {n: aturan.minimalPesan}) : belum,
      pesanPalingLambat: aturan.pesanHariSebelumnya ? this.msg("leadValue", {n: aturan.pesanHariSebelumnya}) : belum,
      ongkosKirim: this.loc(aturan, "ongkir") || belum,
      caraPesan: this.msg("howToOrder"),
      contoh: Boolean(p.contoh),
    };
  }

  /**
   * Check order lines: known ids, whole positive quantities, and the shop's minimum.
   *
   * :param items: The lines, each with id and jumlah.
   * :return: null when they pass, or a refusal.
   */
  checkLines(items) {
    if (!Array.isArray(items) || items.length === 0) {
      return {ok: false, reason: this.msg("noItems"), field: "items"};
    }
    let total = 0;
    const seen = new Set();
    for (const line of items) {
      if (!this.item(line.id)) {
        return {ok: false, reason: this.msg("unknownItem", {id: line.id}), field: "items"};
      }
      if (seen.has(line.id)) {
        return {ok: false, reason: this.msg("onceEach"), field: "items"};
      }
      seen.add(line.id);
      if (!Number.isInteger(line.jumlah) || line.jumlah < 1 || line.jumlah > 1000) {
        return {ok: false, reason: this.msg("qtyRange"), field: "items"};
      }
      total += line.jumlah;
    }
    const minimum = (this.profil.aturan || {}).minimalPesan;
    if (minimum && total < minimum) {
      return {ok: false, reason: this.msg("minOrder", {min: minimum, total: total}), field: "items"};
    }
    return null;
  }

  /**
   * Give the lines with names, prices and the total. Each line keeps the seller's
   * Indonesian name too, for the WhatsApp message.
   *
   * :param items: Lines that passed checkLines.
   * :return: The priced lines, the total in rupiah and the number of boxes.
   */
  priced(items) {
    const lines = [];
    let total = 0;
    let kotak = 0;
    for (const line of items) {
      const item = this.item(line.id);
      const subtotal = item.harga * line.jumlah;
      total += subtotal;
      kotak += line.jumlah;
      lines.push({
        id: item.id,
        nama: this.loc(item, "nama"),
        namaPenjual: item.nama,
        jumlah: line.jumlah,
        hargaSatuan: Toko.rupiah(item.harga),
        subtotal: Toko.rupiah(subtotal),
      });
    }
    return {lines: lines, total: total, totalTeks: Toko.rupiah(total), kotak: kotak};
  }

  /**
   * Check a whole order without changing anything. The page's form, the assistant's
   * action, the confirmation dialog and the bridge window all call this first.
   *
   * :param order: items, tanggal (YYYY-MM-DD), jam (HH:MM, optional), cara ("ambil" or
   *   "antar"), wilayah, alamat, nama and catatan.
   * :param options: perluDataPribadi false skips the name and address, for a request
   *   from another site's assistant; the visitor types them later in this site's window.
   * :param now: The moment to check against; the current time by default.
   * :return: {ok: true, ...summary} or {ok: false, reason, field}.
   */
  checkOrder(order, options = {perluDataPribadi: true}, now = new Date()) {
    const lines = this.checkLines(order.items);
    if (lines !== null) {
      return lines;
    }
    const lang = this.lang();
    const today = this.hariIni(now);
    const tanggal = String(order.tanggal || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || Number.isNaN(Date.parse(`${tanggal}T00:00:00Z`))
        || new Date(`${tanggal}T00:00:00Z`).toISOString().slice(0, 10) !== tanggal) {
      return {ok: false, reason: this.msg("dateFormat"), field: "tanggal"};
    }
    if (tanggal < today.tanggal) {
      return {ok: false, reason: this.msg("datePast", {date: Toko.labelTanggal(tanggal, lang), today: today.label}), field: "tanggal"};
    }
    const lead = (this.profil.aturan || {}).pesanHariSebelumnya;
    if (lead) {
      const earliest = Toko.addDays(today.tanggal, lead);
      if (tanggal < earliest) {
        return {ok: false, reason: this.msg("leadTime", {lead: lead, earliest: Toko.labelTanggal(earliest, lang)}), field: "tanggal"};
      }
    }
    const jam = String(order.jam || "").trim();
    if (jam) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(jam)) {
        return {ok: false, reason: this.msg("timeFormat"), field: "jam"};
      }
      if (jam < this.profil.jamBuka.buka) {
        return {ok: false, reason: this.msg("opensAt", {time: this.profil.jamBuka.buka}), field: "jam"};
      }
      if (this.profil.jamBuka.tutup && jam > this.profil.jamBuka.tutup) {
        return {ok: false, reason: this.msg("closesAt", {time: this.profil.jamBuka.tutup}), field: "jam"};
      }
    }
    const cara = order.cara;
    if (cara !== "antar" && cara !== "ambil") {
      return {ok: false, reason: this.msg("chooseMethod"), field: "cara"};
    }
    if (cara === "ambil" && !this.profil.bisaDiambil) {
      return {ok: false, reason: this.msg("noPickup"), field: "cara"};
    }
    let wilayah = "";
    if (cara === "antar") {
      wilayah = String(order.wilayah || "").trim();
      if (!this.profil.wilayahAntar.includes(wilayah)) {
        return {ok: false, reason: this.msg("areas", {areas: this.profil.wilayahAntar.join(", ")}), field: "wilayah"};
      }
    }
    const summary = {
      ok: true,
      ...this.priced(order.items),
      tanggal: tanggal,
      tanggalLabel: Toko.labelTanggal(tanggal, lang),
      jam: jam,
      cara: cara,
      wilayah: wilayah,
      catatan: String(order.catatan || "").trim().slice(0, 300),
    };
    if (options.perluDataPribadi) {
      const nama = String(order.nama || "").trim();
      if (nama.length < 2 || nama.length > 80) {
        return {ok: false, reason: this.msg("name"), field: "nama"};
      }
      const alamat = String(order.alamat || "").trim();
      if (cara === "antar" && (alamat.length < 5 || alamat.length > 300)) {
        return {ok: false, reason: this.msg("address"), field: "alamat"};
      }
      summary.nama = nama;
      summary.alamat = alamat;
    }
    return summary;
  }

  /**
   * Add days to a date.
   *
   * :param tanggal: The date as YYYY-MM-DD.
   * :param days: The number of days to add.
   * :return: The new date as YYYY-MM-DD.
   */
  static addDays(tanggal, days) {
    const date = new Date(`${tanggal}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  /**
   * Make an order code, such as "PSN-7K3Q", for both sides to refer to.
   *
   * :return: The code.
   */
  static kodeBaru() {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = new Uint8Array(4);
    globalThis.crypto.getRandomValues(bytes);
    let code = "";
    for (const byte of bytes) {
      code += letters[byte % letters.length];
    }
    return `PSN-${code}`;
  }

  /**
   * Write the WhatsApp message for a checked order, always in Indonesian for the seller,
   * and the wa.me link that opens it. For a sample shop, or before the owner fills in a
   * number, there is no link: the message is only shown.
   *
   * :param summary: A passed checkOrder summary, with nama and alamat.
   * :param kode: The order code.
   * :return: The message text, the link or null, and why there is no link (in the page's
   *   language).
   */
  pesanWhatsApp(summary, kode) {
    const rows = [
      `Halo ${this.profil.nama}, saya mau pesan (kode ${kode}):`,
    ];
    for (const line of summary.lines) {
      rows.push(`- ${line.jumlah} × ${line.namaPenjual || line.nama} @ ${line.hargaSatuan} = ${line.subtotal}`);
    }
    rows.push(`Total: ${summary.totalTeks} (${summary.kotak} kotak)`);
    rows.push(`Untuk: ${Toko.labelTanggal(summary.tanggal, "id")}${summary.jam ? `, pukul ${summary.jam}` : ""}`);
    rows.push(summary.cara === "antar" ? `Diantar ke: ${summary.alamat} (${summary.wilayah})` : "Diambil sendiri");
    rows.push(`Nama: ${summary.nama}`);
    if (summary.catatan) {
      rows.push(`Catatan: ${summary.catatan}`);
    }
    rows.push("Mohon konfirmasi dan info rekening untuk transfer. Terima kasih.");
    const teks = rows.join("\n");
    const nomor = String(this.profil.whatsapp || "").replace(/\D/g, "");
    const en = this.lang() === "en";
    let url = null;
    let alasan = "";
    if (this.profil.contoh) {
      alasan = en ? "This is a sample shop, so the message is not sent to anyone." : "Ini toko contoh, jadi pesan tidak dikirim ke siapa pun.";
    } else if (!/^62\d{8,13}$/.test(nomor)) {
      alasan = en ? "The shop's WhatsApp number is not filled in yet, so the message cannot be sent." : "Nomor WhatsApp toko belum diisi, jadi pesan belum bisa dikirim.";
    } else {
      url = `https://wa.me/${nomor}?text=${encodeURIComponent(teks)}`;
    }
    return {teks: teks, url: url, alasan: alasan};
  }
}
