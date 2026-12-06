// The WhatsApp order this shop shares with shopping agents on other sites.
// An order is irreversible, so the runtime runs it in a window on this shop's own site.
// The other site's assistant sends only what to order and when; the visitor types their
// name and address here, and the WhatsApp message goes from their phone to the shop.
// The calling assistant gets back the order code and what was ordered, never the details.
import { PROFIL } from "../profil.js";
import { Toko } from "../toko-logic.js";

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
    const toko = new Toko(PROFIL);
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
    const toko = new Toko(PROFIL);
    const check = toko.checkOrder(args, {perluDataPribadi: false});
    if (!check.ok) {
      return check;
    }
    let caller = "situs lain";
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
    document.title = `Pesan di ${PROFIL.nama}`;
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    document.head.append(sheet);
    const header = PesanWindow.el("header", "", "topbar");
    header.append(PesanWindow.el("span", PROFIL.nama, "brand"), PesanWindow.el("small", "Jendela pesanan"));
    const main = PesanWindow.el("main");
    const intro = PesanWindow.el("section", "", "hero");
    intro.append(
      PesanWindow.el("p", "Pesanan dari asisten di situs lain", "eyebrow"),
      PesanWindow.el("h1", "Periksa pesanan Anda"),
      PesanWindow.el("p", `Asisten di ${state.caller} meminta toko ini menyiapkan pesanan untuk Anda. Tulis nama dan alamat di sini, bukan di chat. Chat itu hanya menerima kode pesanan, bukan data Anda.`, "agent-note"),
    );
    if (PROFIL.contoh) {
      intro.append(PesanWindow.el("p", "Toko contoh: pesan tidak dikirim ke siapa pun.", "sample-note"));
    }
    const card = PesanWindow.el("section", "", "card");
    const list = PesanWindow.el("ul", "", "cart-items");
    for (const line of state.check.lines) {
      const row = PesanWindow.el("li");
      row.append(PesanWindow.el("span", `${line.jumlah} × ${line.nama}`), PesanWindow.el("span", line.subtotal), PesanWindow.el("span"));
      list.append(row);
    }
    const when = `${state.check.tanggalLabel}${state.check.jam ? `, pukul ${state.check.jam}` : ""}`;
    card.append(
      PesanWindow.el("h2", "Pesanan"),
      list,
      PesanWindow.el("p", `Total ${state.check.totalTeks} · ${state.check.kotak} kotak`, "total"),
      PesanWindow.el("p", `Untuk ${when} · ${state.check.cara === "antar" ? `diantar ke ${state.check.wilayah}` : "diambil sendiri"}`),
    );
    const form = PesanWindow.el("form", "", "card");
    form.noValidate = true;
    form.append(PesanWindow.field("nama", "Nama pemesan", "input", "name"));
    if (state.check.cara === "antar") {
      form.append(PesanWindow.field("alamat", `Alamat antar di ${state.check.wilayah}`, "textarea", "street-address"));
    }
    form.append(PesanWindow.field("catatan", "Catatan (opsional)", "textarea", "off"));
    const error = PesanWindow.el("p", "", "error");
    error.setAttribute("role", "alert");
    error.hidden = true;
    const send = PesanWindow.el("button", PROFIL.contoh ? "Lihat pesan WhatsApp" : "Buka WhatsApp untuk mengirim");
    send.type = "submit";
    const cancel = PesanWindow.el("button", "Batalkan", "link");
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
      menu: full.lines,
      total: full.totalTeks,
      untuk: `${full.tanggalLabel}${full.jam ? `, pukul ${full.jam}` : ""}`,
      cara: full.cara === "antar" ? `Diantar ke ${full.wilayah}` : "Diambil sendiri",
    };
    receipt.whatsapp = "WhatsApp dibuka dengan pesan yang sudah terisi. Pesanan sampai ke penjual setelah pengunjung menekan Kirim di WhatsApp. Penjual akan membalas dengan info transfer.";
    if (wa.url) {
      state.done = true;
      // Opened from the visitor's click, so the browser normally allows it. With
      // "noopener" window.open returns null even when it opens, so offer the link too:
      // the window closes once the action resolves, after the visitor clicks it.
      window.open(wa.url, "_blank", "noopener");
      const box = PesanWindow.el("section", "", "card confirmation");
      const link = PesanWindow.el("a", "WhatsApp tidak terbuka? Buka di sini", "button whatsapp");
      link.href = wa.url;
      link.target = "_blank";
      link.rel = "noopener";
      const finish = PesanWindow.el("button", "Selesai, kembali ke chat");
      finish.type = "button";
      const done = () => state.resolve(receipt);
      link.addEventListener("click", () => setTimeout(done, 300));
      finish.addEventListener("click", done);
      box.append(
        PesanWindow.el("h2", `Kode pesanan ${kode}`),
        PesanWindow.el("p", "WhatsApp sudah dibuka dengan pesan pesanan. Tekan Kirim di WhatsApp agar pesanan sampai ke penjual."),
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
    const finish = PesanWindow.el("button", "Selesai, kembali ke chat");
    finish.type = "button";
    finish.addEventListener("click", () => {
      receipt.whatsapp = wa.alasan;
      state.resolve(receipt);
    });
    box.append(
      PesanWindow.el("h2", `Kode pesanan ${kode}`),
      PesanWindow.el("p", wa.alasan, "sample-note"),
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
    main.replaceChildren(PesanWindow.el("p", "Dibatalkan. Tidak ada pesanan yang dibuat.", "card"));
    state.resolve({ok: false, reason: "Pengunjung membatalkan di jendela pesanan toko. Tidak ada pesanan."});
  }
}
