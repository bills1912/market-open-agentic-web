// The WhatsApp order this shop shares with shopping agents on other sites.
// An order is irreversible, so the runtime runs it in a window on this shop's own site.
// The other site's assistant sends only what to order and when; the visitor types their
// name and address here, and the WhatsApp message goes from their phone to the shop.
// The calling assistant gets back the order code and what was ordered, never the details.
import { PROFIL } from "../profil.js";
import { Toko } from "../toko-logic.js";
import { I18n } from "../i18n.js";

/**
 * The shared order window.
 */
export class PesanWindow {
  /**
   * Describe the shared order.
   *
   * :return: The action definition.
   */
  static definition() {
    const toko = new Toko(PROFIL, I18n.current);
    return {
      name: "order_via_whatsapp",
      description: "Prepare a WhatsApp order at this shop for the visitor, in one call, only when the visitor has chosen this shop and asks to order. Use menu ids from get_shop_state and check the shop's rules first. A window opens on this shop's site where the visitor checks the order and types their own name and address, so never ask for them. The visitor then sends the message to the shop in WhatsApp. Returns the order code, the menu, the total and the day, or ok false with the shop's reason, such as the visitor cancelling. No payment is taken.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: PROFIL.pemanggilPesanan,
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["items", "tanggal", "cara"],
        properties: {
          items: {
            type: "array",
            minItems: 1,
            maxItems: toko.menuIds().length,
            description: "One line per menu item.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["id", "jumlah"],
              properties: {
                id: {type: "string", enum: toko.menuIds(), description: "Menu id from get_shop_state."},
                jumlah: {type: "integer", minimum: 1, maximum: 1000, description: "Number of boxes."},
              },
            },
          },
          tanggal: {type: "string", maxLength: 10, description: "The day as YYYY-MM-DD."},
          jam: {type: "string", maxLength: 5, description: "A time as HH:MM, if the visitor gave one."},
          cara: {type: "string", enum: ["antar", "ambil"], description: "antar for delivery, ambil for pickup."},
          wilayah: {type: "string", maxLength: 80, description: "One of the shop's delivery areas. Only for antar."},
        },
      },
      execute: PesanWindow.order,
    };
  }

  /**
   * Check the request with the shop's rules, then ask the visitor in this window.
   *
   * :param args: The validated request.
   * :param context: The bridge's call details, with the calling site's origin.
   * :return: A refusal now, or a promise of the order or the visitor's cancel.
   */
  static order(args, context) {
    const toko = new Toko(PROFIL, I18n.current);
    const check = toko.checkOrder(args, {perluDataPribadi: false});
    if (!check.ok) {
      return check;
    }
    let caller = I18n.t("window.otherSite");
    try {
      caller = new URL(context?.callerOrigin).host;
    } catch {
      // Keep the generic name.
    }
    return new Promise((resolve) => PesanWindow.show({toko, args, check, caller, resolve, done: false}));
  }

  /**
   * Make an element with text and an optional class.
   *
   * :param tag: The tag name.
   * :param text: The text.
   * :param className: The class, or "" for none.
   * :return: The element.
   */
  static el(tag, text = "", className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }

  /**
   * Show the order and the details form.
   *
   * :param state: toko, args, check, caller, resolve and done.
   */
  static show(state) {
    document.documentElement.lang = I18n.lang;
    document.title = I18n.t("window.title", {nama: PROFIL.nama});
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    document.head.append(sheet);
    const header = PesanWindow.el("header", "", "topbar");
    header.append(PesanWindow.el("span", PROFIL.nama, "brand"), PesanWindow.el("small", I18n.t("window.bar")));
    const main = PesanWindow.el("main");
    const intro = PesanWindow.el("section", "", "hero");
    intro.append(
      PesanWindow.el("p", I18n.t("window.eyebrow"), "eyebrow"),
      PesanWindow.el("h1", I18n.t("window.heading")),
      PesanWindow.el("p", I18n.t("window.intro", {caller: state.caller}), "agent-note"),
    );
    if (PROFIL.contoh) {
      intro.append(PesanWindow.el("p", I18n.t("window.sample"), "sample-note"));
    }
    const card = PesanWindow.el("section", "", "card");
    const list = PesanWindow.el("ul", "", "cart-items");
    for (const line of state.check.lines) {
      const row = PesanWindow.el("li");
      row.append(PesanWindow.el("span", `${line.jumlah} × ${line.nama}`), PesanWindow.el("span", line.subtotal), PesanWindow.el("span"));
      list.append(row);
    }
    const when = `${state.check.tanggalLabel}${state.check.jam ? `, ${I18n.t("shop.at", {jam: state.check.jam})}` : ""}`;
    card.append(
      PesanWindow.el("h2", I18n.t("window.order")),
      list,
      PesanWindow.el("p", `${I18n.t("shop.total")} ${state.check.totalTeks} · ${state.check.kotak} ${I18n.t("shop.boxes")}`, "total"),
      PesanWindow.el("p", I18n.t("window.when", {when: when, method: state.check.cara === "antar" ? I18n.t("window.deliverTo", {wilayah: state.check.wilayah}) : I18n.t("window.pickup")})),
    );
    const form = PesanWindow.el("form", "", "card");
    form.noValidate = true;
    form.append(PesanWindow.field("nama", I18n.t("shop.name"), "input", "name"));
    if (state.check.cara === "antar") {
      form.append(PesanWindow.field("alamat", I18n.t("window.address", {wilayah: state.check.wilayah}), "textarea", "street-address"));
    }
    form.append(PesanWindow.field("catatan", I18n.t("shop.note"), "textarea", "off"));
    const error = PesanWindow.el("p", "", "error");
    error.setAttribute("role", "alert");
    error.hidden = true;
    const send = PesanWindow.el("button", I18n.t(PROFIL.contoh ? "window.showMessage" : "window.openWhatsApp"));
    send.type = "submit";
    const cancel = PesanWindow.el("button", I18n.t("window.cancel"), "link");
    cancel.type = "button";
    form.append(error, send, cancel);
    form.addEventListener("submit", (event) => PesanWindow.submit(state, form, error, main, event));
    cancel.addEventListener("click", () => PesanWindow.cancel(state, main));
    main.append(intro, card, form);
    document.body.append(header, main);
    form.elements.nama.focus();
  }

  /**
   * Make a labelled field.
   *
   * :param name: The field name.
   * :param text: The label.
   * :param tag: input or textarea.
   * :param autocomplete: The autocomplete hint.
   * :return: A wrapper with the label and the field.
   */
  static field(name, text, tag, autocomplete) {
    const wrap = PesanWindow.el("div");
    const label = PesanWindow.el("label", text);
    label.htmlFor = `w-${name}`;
    const input = document.createElement(tag);
    input.id = `w-${name}`;
    input.name = name;
    input.autocomplete = autocomplete;
    input.maxLength = name === "nama" ? 80 : 300;
    wrap.append(label, input);
    return wrap;
  }

  /**
   * Check the details with the shop's rules, then open WhatsApp from the visitor's click.
   *
   * :param state: The window state.
   * :param form: The details form.
   * :param error: The error line.
   * :param main: The window content.
   * :param event: The submit event.
   */
  static submit(state, form, error, main, event) {
    event.preventDefault();
    if (state.done) {
      return;
    }
    const f = form.elements;
    const full = state.toko.checkOrder({
      ...state.args,
      nama: f.nama.value,
      alamat: f.alamat ? f.alamat.value : "",
      catatan: f.catatan.value,
    });
    if (!full.ok) {
      error.textContent = full.reason;
      error.hidden = false;
      return;
    }
    const kode = Toko.kodeBaru();
    const wa = state.toko.pesanWhatsApp(full, kode);
    const receipt = {
      ok: true,
      kode: kode,
      toko: PROFIL.nama,
      menu: full.lines.map(({namaPenjual, ...line}) => line),
      total: full.totalTeks,
      untuk: `${full.tanggalLabel}${full.jam ? `, ${I18n.t("shop.at", {jam: full.jam})}` : ""}`,
      cara: full.cara === "antar" ? I18n.t("window.deliverTo", {wilayah: full.wilayah}) : I18n.t("window.pickup"),
    };
    receipt.whatsapp = "WhatsApp opened with the order message filled in. The order reaches the seller when the visitor presses Send in WhatsApp; the seller replies with transfer details.";
    if (wa.url) {
      state.done = true;
      // Opened from the visitor's click, so the browser normally allows it. With
      // "noopener" window.open returns null even when it opens, so offer the link too:
      // the window closes once the action resolves, after the visitor clicks it.
      window.open(wa.url, "_blank", "noopener");
      const box = PesanWindow.el("section", "", "card confirmation");
      const link = PesanWindow.el("a", I18n.t("window.notOpened"), "button whatsapp");
      link.href = wa.url;
      link.target = "_blank";
      link.rel = "noopener";
      const finish = PesanWindow.el("button", I18n.t("window.done"));
      finish.type = "button";
      const done = () => state.resolve(receipt);
      link.addEventListener("click", () => setTimeout(done, 300));
      finish.addEventListener("click", done);
      box.append(
        PesanWindow.el("h2", I18n.t("window.codeHeading", {kode: kode})),
        PesanWindow.el("p", I18n.t("window.opened")),
        link,
        PesanWindow.el("p"),
        finish,
      );
      main.replaceChildren(box);
      return;
    }
    // A sample shop, or no number yet: show the message, and finish on the visitor's click.
    state.done = true;
    const box = PesanWindow.el("section", "", "card confirmation");
    const finish = PesanWindow.el("button", I18n.t("window.done"));
    finish.type = "button";
    finish.addEventListener("click", () => {
      receipt.whatsapp = wa.alasan;
      state.resolve(receipt);
    });
    box.append(
      PesanWindow.el("h2", I18n.t("window.codeHeading", {kode: kode})),
      PesanWindow.el("p", wa.alasan, "sample-note"),
      PesanWindow.el("p", I18n.t("shop.messageNote"), "muted"),
      PesanWindow.el("pre", wa.teks, "message"),
      finish,
    );
    main.replaceChildren(box);
  }

  /**
   * End without ordering after the visitor cancels.
   *
   * :param state: The window state.
   * :param main: The window content.
   */
  static cancel(state, main) {
    if (state.done) {
      return;
    }
    state.done = true;
    main.replaceChildren(PesanWindow.el("p", I18n.t("window.cancelled"), "card"));
    state.resolve({ok: false, reason: "The visitor cancelled in the shop's order window. No order was made."});
  }
}
