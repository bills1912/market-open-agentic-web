// The shopping agent's page: the offers table the assistant fills in, and the list of
// shops it can ask. One page object, App.page, for the page and the assistant's actions.
import { MITRA } from "./mitra.js";
import { Indeks } from "./indeks-logic.js";
import { I18n } from "./i18n.js";

/**
 * The page object.
 */
export class App {
  /**
   * The one page object.
   */
  static page = null;

  /**
   * Start with no offers.
   *
   * :param doc: The page's document.
   */
  constructor(doc) {
    this.doc = doc;
    this.offers = [];
    this.request = "";
  }

  /**
   * Make the page object, show the shops it can ask, and wire the clear button.
   *
   * :param doc: The page's document.
   * :return: The page object.
   */
  static start(doc) {
    const page = new App(doc);
    App.page = page;
    I18n.start();
    page.renderPartners();
    doc.getElementById("index-link").href = MITRA.indeksHalaman;
    doc.getElementById("clear-offers").addEventListener("click", () => page.clearOffers());
    page.renderOffers();
    I18n.onChange(() => {
      page.renderPartners();
      page.renderOffers();
    });
    return page;
  }

  /**
   * List the shops this assistant can ask, with sample shops marked.
   */
  renderPartners() {
    const doc = this.doc;
    const list = doc.getElementById("partners");
    list.replaceChildren();
    for (const shop of MITRA.toko) {
      const item = doc.createElement("li");
      const link = doc.createElement("a");
      link.href = shop.halaman;
      link.textContent = shop.nama;
      item.append(link, ` · ${shop.lokasi.kecamatan}, ${shop.lokasi.kabupaten}`);
      if (shop.contoh) {
        const pill = doc.createElement("span");
        pill.className = "pill warn";
        pill.textContent = I18n.t("buyer.sample");
        item.append(" ", pill);
      }
      list.append(item);
    }
  }

  /**
   * Work out today's date in Indonesia's western time zone, where the shops are.
   *
   * :return: Today as YYYY-MM-DD with its weekday, and the time.
   */
  static today() {
    const parts = {};
    const format = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
    for (const part of format.formatToParts(new Date())) {
      parts[part.type] = part.value;
    }
    const tanggal = `${parts.year}-${parts.month}-${parts.day}`;
    const label = new Intl.DateTimeFormat(I18n.lang === "en" ? "en-GB" : "id-ID", {
      timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric",
    }).format(new Date(`${tanggal}T12:00:00Z`));
    return {tanggal: tanggal, label: label, jam: `${parts.hour}:${parts.minute}`, zonaWaktu: "Asia/Jakarta (WIB)"};
  }

  /**
   * Read the page: today, the offers shown, and the shops this assistant can ask.
   *
   * :return: The state as plain data.
   */
  getState() {
    return {
      bahasaHalaman: I18n.lang === "en" ? "English" : "Bahasa Indonesia",
      hariIni: App.today(),
      permintaan: this.request,
      penawaran: this.offers.map((row) => ({...row})),
      tokoYangBisaDitanya: MITRA.toko.map((shop) => ({nama: shop.nama, alatMitra: shop.alat, halaman: shop.halaman, contoh: shop.contoh})),
    };
  }

  /**
   * Find shops in the open index by category and delivery area, and say which ones this
   * assistant can ask. Reads the index's public registry.json; if it cannot be reached,
   * uses the copy made when this site was built, and says so.
   *
   * :param query: kategori, wilayah and kata.
   * :return: Today and the matches, each with its partner tool or null.
   */
  async findShops(query) {
    let registry = MITRA.registrySnapshot;
    let sumber = "the copy of the open index made when this site was built";
    try {
      const response = await fetch(MITRA.indeksRegistry, {cache: "no-store"});
      if (response.ok) {
        registry = await response.json();
        sumber = `the open index (${MITRA.indeksRegistry})`;
      }
    } catch {
      // Keep the snapshot.
    }
    const result = new Indeks(registry).cari(query);
    const tools = new Map(MITRA.toko.map((shop) => [shop.jaringan, shop.alat]));
    return {
      hariIni: App.today(),
      sumber: sumber,
      urutan: result.urutan,
      hasil: result.hasil.map((shop) => ({
        ...shop,
        alatMitra: tools.get(shop.jaringanAgen) || null,
        catatan: tools.has(shop.jaringanAgen) ? "Can be asked with this partner tool." : "Cannot be asked from this site yet; give its page link.",
      })),
    };
  }

  /**
   * Show the shops' offers side by side, replacing the table.
   *
   * :param args: permintaan (the visitor's request in a few words) and penawaran rows.
   * :return: The rows shown.
   */
  saveOffers(args) {
    this.request = args.permintaan;
    this.offers = args.penawaran.map((row) => ({...row}));
    this.renderOffers();
    return {ok: true, ditampilkan: this.offers.length};
  }

  /**
   * Empty the offers table.
   *
   * :return: The empty state.
   */
  clearOffers() {
    this.request = "";
    this.offers = [];
    this.renderOffers();
    return {ok: true, ditampilkan: 0};
  }

  /**
   * Draw the offers table.
   */
  renderOffers() {
    const body = this.doc.getElementById("offers-body");
    body.replaceChildren();
    for (const row of this.offers) {
      const tr = this.doc.createElement("tr");
      const shop = this.doc.createElement("td");
      if (row.halaman) {
        const link = this.doc.createElement("a");
        link.href = row.halaman;
        link.textContent = row.toko;
        shop.append(link);
      } else {
        shop.textContent = row.toko;
      }
      tr.append(shop);
      for (const key of ["menu", "hargaSatuan", "perkiraanTotal", "bisaTanggalItu", "syarat", "ongkir"]) {
        const td = this.doc.createElement("td");
        td.textContent = row[key] || "-";
        tr.append(td);
      }
      body.append(tr);
    }
    this.doc.getElementById("offers-request").textContent = this.request ? I18n.t("buyer.request", {request: this.request}) : "";
    this.doc.getElementById("offers-empty").hidden = this.offers.length > 0;
    this.doc.getElementById("offers-table").hidden = this.offers.length === 0;
  }
}

if (typeof document !== "undefined" && document.getElementById("offers-body")) {
  App.start(document);
}
