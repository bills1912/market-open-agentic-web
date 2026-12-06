// The shop page: renders the menu, the basket and the order form from profil.js, and
// exports one page object, App.page, whose methods both the page's own buttons and the
// assistant's actions (site-actions.js) call, so both follow the same rules.
import { PROFIL } from "./profil.js";
import { Toko } from "./toko-logic.js";

/**
 * The page object: basket state, rendering and the operations on it.
 */
export class App {
  /**
   * The shop's rules, shared with the bridge window and the tests.
   */
  static toko = new Toko(PROFIL);

  /**
   * The one page object, made at startup.
   */
  static page = null;

  /**
   * Start with an empty basket.
   *
   * :param doc: The page's document.
   */
  constructor(doc) {
    this.doc = doc;
    this.cart = new Map();
    this.version = 0;
    this.lastOrder = null;
  }

  /**
   * Make the page object, render the page and wire its buttons.
   *
   * :param doc: The page's document.
   * :return: The page object.
   */
  static start(doc) {
    const page = new App(doc);
    App.page = page;
    page.renderShop();
    page.renderMenu();
    page.renderCart();
    page.wireForm();
    return page;
  }

  /**
   * Find an element by id.
   *
   * :param id: The element id.
   * :return: The element, or null.
   */
  el(id) {
    return this.doc.getElementById(id);
  }

  /**
   * Make an element with text and an optional class.
   *
   * :param tag: The tag name.
   * :param text: The text.
   * :param className: The class, or "" for none.
   * :return: The element.
   */
  make(tag, text = "", className = "") {
    const element = this.doc.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }

  /**
   * Fill in the shop's name, place and facts from the profile.
   */
  renderShop() {
    const fakta = App.toko.fakta();
    this.el("shop-name").textContent = PROFIL.nama;
    this.el("shop-kind").textContent = `${PROFIL.kategori} · ${PROFIL.lokasi.kecamatan}, ${PROFIL.lokasi.kabupaten}`;
    this.el("shop-description").textContent = PROFIL.deskripsi;
    this.el("sample-note").hidden = !PROFIL.contoh;
    const facts = this.el("shop-facts");
    facts.replaceChildren();
    const rows = [
      ["Lokasi", fakta.lokasi],
      ["Jam buka", fakta.jamBuka],
      ["Wilayah antar", fakta.wilayahAntar.join(", ")],
      ["Ambil sendiri", fakta.bisaDiambilSendiri ? "Bisa" : "Belum dicantumkan"],
      ["Pembayaran", fakta.pembayaran.join(", ")],
      ["Minimal pesan", fakta.minimalPesan],
      ["Pesan paling lambat", fakta.pesanPalingLambat],
      ["Ongkos kirim", fakta.ongkosKirim],
    ];
    for (const [label, value] of rows) {
      facts.append(this.make("dt", label), this.make("dd", value));
    }
    this.el("how-to-order").textContent = fakta.caraPesan;
    if (fakta.catatanHarga) {
      this.el("price-note").textContent = fakta.catatanHarga;
    }
    const today = App.toko.hariIni();
    const date = this.el("order-tanggal");
    date.min = today.tanggal;
    const area = this.el("order-wilayah");
    area.replaceChildren();
    for (const name of PROFIL.wilayahAntar) {
      const option = this.make("option", name);
      option.value = name;
      area.append(option);
    }
    const pickup = this.el("cara-ambil");
    pickup.disabled = !PROFIL.bisaDiambil;
    pickup.textContent = PROFIL.bisaDiambil ? "Ambil sendiri" : "Ambil sendiri (belum tersedia)";
  }

  /**
   * Show each menu item with a quantity field and an add button.
   */
  renderMenu() {
    const list = this.el("menu-items");
    list.replaceChildren();
    for (const item of App.toko.menuState()) {
      const card = this.make("article", "", "menu-item");
      const qty = this.make("input");
      qty.type = "number";
      qty.min = "1";
      qty.max = "1000";
      qty.value = "1";
      qty.id = `qty-${item.id}`;
      qty.setAttribute("aria-label", `Jumlah ${item.nama}`);
      const add = this.make("button", "Tambah");
      add.type = "button";
      add.addEventListener("click", this.onAdd.bind(this, item.id, qty));
      const row = this.make("div", "", "menu-row");
      row.append(qty, add);
      card.append(
        this.make("h3", item.nama),
        this.make("p", `${item.porsi} · ${item.isi}`, "muted"),
        this.make("p", item.harga, "price"),
        row,
      );
      list.append(card);
    }
  }

  /**
   * Handle the page's own add button.
   *
   * :param id: The menu id.
   * :param input: The quantity field.
   */
  onAdd(id, input) {
    const result = this.addItem(id, Number.parseInt(input.value, 10));
    this.el("cart-status").textContent = result.ok === false ? result.reason : "Keranjang diperbarui.";
  }

  /**
   * Give the basket as order lines.
   *
   * :return: Lines with id and jumlah.
   */
  cartItems() {
    const items = [];
    for (const [id, jumlah] of this.cart) {
      items.push({id: id, jumlah: jumlah});
    }
    return items;
  }

  /**
   * Give the basket with prices and its version.
   *
   * :return: The basket as plain data.
   */
  cartState() {
    const items = this.cartItems();
    if (items.length === 0) {
      return {items: [], total: Toko.rupiah(0), kotak: 0, version: this.version};
    }
    const priced = App.toko.priced(items);
    return {items: priced.lines, total: priced.totalTeks, kotak: priced.kotak, version: this.version};
  }

  /**
   * Read everything the assistant needs: today, the shop's facts, the menu, the basket
   * and the latest order made in this tab. Copies only, never live objects.
   *
   * :return: The state as plain JSON data.
   */
  getState() {
    return {
      hariIni: App.toko.hariIni(),
      toko: {...App.toko.fakta(), tautanHalaman: this.doc.location ? this.doc.location.href.split("#")[0] : ""},
      menu: App.toko.menuState(),
      keranjang: this.cartState(),
      pesananTerakhir: this.lastOrder ? {...this.lastOrder} : null,
    };
  }

  /**
   * Add boxes of one menu item to the basket.
   *
   * :param id: The menu id.
   * :param jumlah: How many to add.
   * :return: The basket, or a refusal.
   */
  addItem(id, jumlah) {
    if (!App.toko.item(id)) {
      return {ok: false, reason: `Menu "${id}" tidak ada.`, field: "id"};
    }
    if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 1000) {
      return {ok: false, reason: "Jumlah harus angka bulat 1 sampai 1000.", field: "jumlah"};
    }
    const next = (this.cart.get(id) || 0) + jumlah;
    if (next > 1000) {
      return {ok: false, reason: "Paling banyak 1000 kotak per menu.", field: "jumlah"};
    }
    this.cart.set(id, next);
    this.version += 1;
    this.renderCart();
    return {ok: true, keranjang: this.cartState()};
  }

  /**
   * Set exact quantities; 0 removes an item. Checks every line before changing any.
   *
   * :param items: Lines with id and jumlah.
   * :return: The basket, or a refusal.
   */
  setQuantities(items) {
    for (const line of items) {
      if (!App.toko.item(line.id)) {
        return {ok: false, reason: `Menu "${line.id}" tidak ada.`, field: "items"};
      }
      if (!Number.isInteger(line.jumlah) || line.jumlah < 0 || line.jumlah > 1000) {
        return {ok: false, reason: "Jumlah harus angka bulat 0 sampai 1000.", field: "items"};
      }
    }
    for (const line of items) {
      if (line.jumlah === 0) {
        this.cart.delete(line.id);
      } else {
        this.cart.set(line.id, line.jumlah);
      }
    }
    this.version += 1;
    this.renderCart();
    return {ok: true, keranjang: this.cartState()};
  }

  /**
   * Show the basket, its total, and whether the order button can be used.
   */
  renderCart() {
    const state = this.cartState();
    const list = this.el("cart-items");
    list.replaceChildren();
    for (const line of state.items) {
      const row = this.make("li");
      const remove = this.make("button", "Hapus", "link");
      remove.type = "button";
      remove.addEventListener("click", this.setQuantities.bind(this, [{id: line.id, jumlah: 0}]));
      row.append(this.make("span", `${line.jumlah} × ${line.nama}`), this.make("span", line.subtotal), remove);
      list.append(row);
    }
    this.el("empty-cart").hidden = state.items.length > 0;
    this.el("cart-total").textContent = `${state.total} · ${state.kotak} kotak`;
    this.el("place-order").disabled = state.items.length === 0;
  }

  /**
   * Check an order of the whole basket without changing anything.
   *
   * :param args: tanggal, jam, cara, wilayah, alamat, nama, catatan and expectedVersion.
   * :return: The summary, or a refusal.
   */
  checkOrder(args) {
    if (args.expectedVersion !== this.version) {
      return {ok: false, reason: "Keranjang sudah berubah. Baca keranjang lagi lalu ulangi.", field: "expectedVersion"};
    }
    return App.toko.checkOrder({...args, items: this.cartItems()});
  }

  /**
   * Prepare the WhatsApp order for the whole basket: check it, give it a code, show the
   * message on the page and open WhatsApp when the shop has a number. The order reaches
   * the shop only when the visitor sends the message in WhatsApp.
   *
   * :param args: The same fields as checkOrder.
   * :return: The receipt, or a refusal.
   */
  placeOrder(args) {
    const check = this.checkOrder(args);
    if (!check.ok) {
      return check;
    }
    const kode = Toko.kodeBaru();
    const wa = App.toko.pesanWhatsApp(check, kode);
    this.lastOrder = {
      kode: kode,
      menu: check.lines,
      total: check.totalTeks,
      kotak: check.kotak,
      untuk: `${check.tanggalLabel}${check.jam ? `, pukul ${check.jam}` : ""}`,
      cara: check.cara === "antar" ? `Diantar ke ${check.wilayah}` : "Diambil sendiri",
      whatsappSiap: Boolean(wa.url),
    };
    this.showConfirmation(kode, check, wa);
    let opened = false;
    if (wa.url && typeof window !== "undefined") {
      // Without "noopener" in the features, window.open reports whether a tab opened;
      // drop the opener afterwards so wa.me cannot reach this page.
      const tab = window.open(wa.url, "_blank");
      if (tab) {
        tab.opener = null;
        opened = true;
      }
    }
    return {
      ok: true,
      kode: kode,
      menu: check.lines,
      total: check.totalTeks,
      untuk: this.lastOrder.untuk,
      cara: this.lastOrder.cara,
      whatsapp: wa.url
        ? (opened ? "WhatsApp dibuka dengan pesan yang sudah terisi. Pesanan sampai ke penjual setelah pengunjung menekan Kirim di WhatsApp."
          : "Tombol Kirim lewat WhatsApp sudah muncul di halaman. Pesanan sampai ke penjual setelah pengunjung membukanya dan menekan Kirim.")
        : wa.alasan,
    };
  }

  /**
   * Show the order code, the message and the WhatsApp button.
   *
   * :param kode: The order code.
   * :param check: The passed summary.
   * :param wa: The message, its link and why there may be none.
   */
  showConfirmation(kode, check, wa) {
    const box = this.el("confirmation");
    this.el("confirm-code").textContent = kode;
    this.el("confirm-message").textContent = wa.teks;
    const link = this.el("confirm-whatsapp");
    link.hidden = !wa.url;
    if (wa.url) {
      link.href = wa.url;
    }
    this.el("confirm-note").textContent = wa.url
      ? "Pesanan sampai ke penjual setelah Anda menekan Kirim di WhatsApp."
      : wa.alasan;
    box.hidden = false;
  }

  /**
   * Wire the page's own order form to the same operation the assistant uses.
   */
  wireForm() {
    const form = this.el("order-form");
    const cara = this.el("order-cara");
    const sync = () => {
      this.el("delivery-fields").hidden = cara.value !== "antar";
    };
    cara.addEventListener("change", sync);
    sync();
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const f = form.elements;
      const result = this.placeOrder({
        tanggal: f.tanggal.value,
        jam: f.jam.value,
        cara: f.cara.value,
        wilayah: f.wilayah.value,
        alamat: f.alamat.value,
        nama: f.nama.value,
        catatan: f.catatan.value,
        expectedVersion: this.version,
      });
      const error = this.el("order-error");
      error.textContent = result.ok ? "" : result.reason;
      error.hidden = result.ok;
      if (result.ok) {
        this.el("confirmation").focus();
      } else if (f[result.field]) {
        f[result.field].focus();
      }
    });
  }
}

if (typeof document !== "undefined" && document.getElementById("menu-items")) {
  App.start(document);
}
