// The shop page: renders the menu, the basket and the order form from profil.js, and
// exports one page object, App.page, whose methods both the page's own buttons and the
// assistant's actions (site-actions.js) call, so both follow the same rules.
// Text follows the page's language (ID | EN switch); the seller's WhatsApp message is
// always Indonesian.
import { PROFIL } from "./profil.js";
import { Toko } from "./toko-logic.js";
import { I18n } from "./i18n.js";

/**
 * The page object: basket state, rendering and the operations on it.
 */
export class App {
  /**
   * The shop's rules, shared with the bridge window and the tests, in the page's language.
   */
  static toko = new Toko(PROFIL, I18n.current);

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
    this.lastWhatsApp = null;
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
    I18n.vars = App.vars;
    I18n.start();
    page.renderAll();
    page.wireForm();
    I18n.onChange(() => page.renderAll());
    return page;
  }

  /**
   * The values page text fills in: the shop's name, place and kind.
   *
   * :return: The values.
   */
  static vars() {
    return {
      nama: PROFIL.nama,
      lokasi: `${PROFIL.lokasi.kecamatan}, ${PROFIL.lokasi.kabupaten}`,
      kategori: App.toko.loc(PROFIL, "kategori"),
    };
  }

  /**
   * Draw everything that depends on the language.
   */
  renderAll() {
    this.renderShop();
    this.renderMenu();
    this.renderCart();
    if (this.lastWhatsApp) {
      this.el("confirm-note").textContent = this.lastWhatsApp.url ? I18n.t("shop.sendNote") : this.whatsAppReason();
    }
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
    this.el("shop-kind").textContent = I18n.t("shop.kind");
    this.el("shop-description").textContent = fakta.deskripsi;
    this.el("sample-note").hidden = !PROFIL.contoh;
    const facts = this.el("shop-facts");
    facts.replaceChildren();
    const rows = [
      ["fact.location", fakta.lokasi],
      ["fact.hours", fakta.jamBuka],
      ["fact.areas", fakta.wilayahAntar.join(", ")],
      ["fact.pickup", fakta.bisaDiambilSendiri ? I18n.t("fact.yes") : I18n.t("fact.notStated")],
      ["fact.payment", fakta.pembayaran.join(", ")],
      ["fact.minimum", fakta.minimalPesan],
      ["fact.lead", fakta.pesanPalingLambat],
      ["fact.fee", fakta.ongkosKirim],
    ];
    for (const [label, value] of rows) {
      facts.append(this.make("dt", I18n.t(label)), this.make("dd", value));
    }
    this.el("how-to-order").textContent = fakta.caraPesan;
    this.el("price-note").textContent = fakta.catatanHarga || "";
    const today = App.toko.hariIni();
    this.el("order-tanggal").min = today.tanggal;
    const area = this.el("order-wilayah");
    if (!area.childElementCount) {
      for (const name of PROFIL.wilayahAntar) {
        const option = this.make("option", name);
        option.value = name;
        area.append(option);
      }
    }
    const pickup = this.el("cara-ambil");
    pickup.disabled = !PROFIL.bisaDiambil;
    pickup.textContent = I18n.t(PROFIL.bisaDiambil ? "shop.pickup" : "shop.pickupNone");
  }

  /**
   * Show each menu item with a quantity field and an add button, keeping the
   * quantities already typed.
   */
  renderMenu() {
    const list = this.el("menu-items");
    const typed = new Map();
    for (const input of list.querySelectorAll("input[type=number]")) {
      typed.set(input.id, input.value);
    }
    list.replaceChildren();
    for (const item of App.toko.menuState()) {
      const card = this.make("article", "", "menu-item");
      const qty = this.make("input");
      qty.type = "number";
      qty.min = "1";
      qty.max = "1000";
      qty.id = `qty-${item.id}`;
      qty.value = typed.get(qty.id) || "1";
      qty.setAttribute("aria-label", I18n.t("shop.qty", {item: item.nama}));
      const add = this.make("button", I18n.t("shop.add"));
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
    this.el("cart-status").textContent = result.ok === false ? result.reason : I18n.t("shop.cartUpdated");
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
    const lines = priced.lines.map(({namaPenjual, ...line}) => line);
    return {items: lines, total: priced.totalTeks, kotak: priced.kotak, version: this.version};
  }

  /**
   * Read everything the assistant needs: today, the shop's facts, the menu, the basket
   * and the latest order made in this tab. Copies only, never live objects.
   *
   * :return: The state as plain JSON data.
   */
  getState() {
    return {
      bahasaHalaman: I18n.lang === "en" ? "English" : "Bahasa Indonesia",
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
      return {ok: false, reason: App.toko.msg("unknownItem", {id: id}), field: "id"};
    }
    if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 1000) {
      return {ok: false, reason: App.toko.msg("qtyRange"), field: "jumlah"};
    }
    const next = (this.cart.get(id) || 0) + jumlah;
    if (next > 1000) {
      return {ok: false, reason: App.toko.msg("qtyRange"), field: "jumlah"};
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
        return {ok: false, reason: App.toko.msg("unknownItem", {id: line.id}), field: "items"};
      }
      if (!Number.isInteger(line.jumlah) || line.jumlah < 0 || line.jumlah > 1000) {
        return {ok: false, reason: App.toko.msg("qtyRange"), field: "items"};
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
      const remove = this.make("button", I18n.t("shop.remove"), "link");
      remove.type = "button";
      remove.addEventListener("click", this.setQuantities.bind(this, [{id: line.id, jumlah: 0}]));
      row.append(this.make("span", `${line.jumlah} × ${line.nama}`), this.make("span", line.subtotal), remove);
      list.append(row);
    }
    this.el("empty-cart").hidden = state.items.length > 0;
    this.el("cart-total").textContent = `${state.total} · ${state.kotak} ${I18n.t("shop.boxes")}`;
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
      return {ok: false, reason: I18n.lang === "en" ? "The basket has changed. Read it again, then retry." : "Keranjang sudah berubah. Baca keranjang lagi lalu ulangi.", field: "expectedVersion"};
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
    const when = `${check.tanggalLabel}${check.jam ? `, ${I18n.t("shop.at", {jam: check.jam})}` : ""}`;
    const lines = check.lines.map(({namaPenjual, ...line}) => line);
    this.lastOrder = {
      kode: kode,
      menu: lines,
      total: check.totalTeks,
      kotak: check.kotak,
      untuk: when,
      cara: check.cara === "antar" ? I18n.t("window.deliverTo", {wilayah: check.wilayah}) : I18n.t("window.pickup"),
      whatsappSiap: Boolean(wa.url),
    };
    this.lastWhatsApp = wa;
    this.showConfirmation(kode, wa);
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
    const en = I18n.lang === "en";
    let status = wa.alasan;
    if (wa.url && opened) {
      status = en ? "WhatsApp opened with the message filled in. The order reaches the seller when the visitor presses Send in WhatsApp."
        : "WhatsApp dibuka dengan pesan yang sudah terisi. Pesanan sampai ke penjual setelah pengunjung menekan Kirim di WhatsApp.";
    } else if (wa.url) {
      status = en ? "A Send via WhatsApp button is on the page. The order reaches the seller when the visitor opens it and presses Send."
        : "Tombol Kirim lewat WhatsApp sudah muncul di halaman. Pesanan sampai ke penjual setelah pengunjung membukanya dan menekan Kirim.";
    }
    return {ok: true, kode: kode, menu: lines, total: check.totalTeks, untuk: when, cara: this.lastOrder.cara, whatsapp: status};
  }

  /**
   * Give why the order has no WhatsApp link, in the current language.
   *
   * :return: The reason.
   */
  whatsAppReason() {
    return App.toko.pesanWhatsApp({lines: [], totalTeks: "", kotak: 0, tanggal: "2026-01-01", cara: "ambil"}, "").alasan;
  }

  /**
   * Show the order code, the message and the WhatsApp button.
   *
   * :param kode: The order code.
   * :param wa: The message, its link and why there may be none.
   */
  showConfirmation(kode, wa) {
    const box = this.el("confirmation");
    this.el("confirm-code").textContent = kode;
    this.el("confirm-message").textContent = wa.teks;
    const link = this.el("confirm-whatsapp");
    link.hidden = !wa.url;
    if (wa.url) {
      link.href = wa.url;
    }
    this.el("confirm-note").textContent = wa.url ? I18n.t("shop.sendNote") : wa.alasan;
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
