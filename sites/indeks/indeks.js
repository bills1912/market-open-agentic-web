// The open index page: a filterable list of the businesses in registry.js, and one page
// object, App.page, whose search both the page's filters and the assistant's action use.
import { REGISTRY } from "./registry.js";
import { Indeks } from "./indeks-logic.js";

/**
 * The page object.
 */
export class App {
  /**
   * The search over the registry.
   */
  static indeks = new Indeks(REGISTRY);

  /**
   * The one page object.
   */
  static page = null;

  /**
   * Keep the document and the last search shown.
   *
   * :param doc: The page's document.
   */
  constructor(doc) {
    this.doc = doc;
    this.query = {};
  }

  /**
   * Make the page object and show every listing.
   *
   * :param doc: The page's document.
   * :return: The page object.
   */
  static start(doc) {
    const page = new App(doc);
    App.page = page;
    const select = doc.getElementById("f-kategori");
    for (const tag of App.indeks.categories()) {
      const option = doc.createElement("option");
      option.value = tag;
      option.textContent = tag;
      select.append(option);
    }
    doc.getElementById("filters").addEventListener("submit", (event) => {
      event.preventDefault();
      const f = event.target.elements;
      page.show({kategori: f.kategori.value, wilayah: f.wilayah.value, kata: f.kata.value});
    });
    doc.getElementById("count").textContent = String(REGISTRY.usaha.length);
    doc.getElementById("updated").textContent = REGISTRY.diperbarui;
    page.show({});
    return page;
  }

  /**
   * Search without changing the page.
   *
   * :param query: kategori, wilayah and kata.
   * :return: The search result.
   */
  search(query) {
    return App.indeks.cari(query);
  }

  /**
   * Search and show the result on the page.
   *
   * :param query: kategori, wilayah and kata.
   * :return: The search result.
   */
  show(query) {
    this.query = {...query};
    const result = this.search(query);
    const list = this.doc.getElementById("results");
    list.replaceChildren();
    for (const usaha of result.hasil) {
      const item = this.doc.createElement("li");
      const title = this.doc.createElement("h3");
      const link = this.doc.createElement("a");
      link.href = usaha.halaman;
      link.textContent = usaha.nama;
      title.append(link);
      const meta = this.doc.createElement("p");
      meta.className = "muted";
      meta.textContent = `${usaha.jenis} · ${usaha.lokasi} · antar ke ${usaha.wilayahAntar.join(", ")}`;
      const about = this.doc.createElement("p");
      about.textContent = usaha.deskripsi;
      const net = this.doc.createElement("p");
      const code = this.doc.createElement("code");
      code.textContent = usaha.jaringanAgen;
      net.append("Jaringan agen: ", code);
      item.append(title, meta, about, net);
      if (usaha.contoh) {
        const pill = this.doc.createElement("span");
        pill.className = "pill warn";
        pill.textContent = "Toko contoh";
        item.prepend(pill);
      }
      list.append(item);
    }
    this.doc.getElementById("result-note").textContent = result.hasil.length
      ? `${result.hasil.length} usaha cocok. ${result.urutan}`
      : "Belum ada usaha yang cocok.";
    return result;
  }
}

if (typeof document !== "undefined" && document.getElementById("results")) {
  App.start(document);
}
