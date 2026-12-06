// The no-code sign-up form: a shop owner fills it in once and gets a profile in the
// Pasar Agen format (the same as profil/<slug>.json), to download, copy, or send as a
// GitHub issue. The kit's generator turns that profile into the shop's own agentic site.
// Nothing is sent anywhere until the owner chooses to.
import { I18n } from "./i18n.js";

/**
 * The form, its menu rows and the profile it makes.
 */
class JoinForm {
  /**
   * Wire the form.
   *
   * :param doc: The page's document.
   */
  constructor(doc) {
    this.doc = doc;
    this.form = doc.getElementById("join-form");
    this.entries = doc.getElementById("menu-entries");
    this.error = doc.getElementById("join-error");
    this.repo = doc.querySelector("footer a[href$='/LICENSE']")?.href.replace(/\/blob\/main\/LICENSE$/, "") || "";
    doc.getElementById("add-item").addEventListener("click", () => this.addItem());
    this.form.addEventListener("submit", (event) => this.submit(event));
    this.form.addEventListener("input", () => this.clearError());
    doc.getElementById("join-copy").addEventListener("click", () => this.copy());
    this.addItem();
    I18n.start();
    this.labelItems();
    I18n.onChange(() => this.labelItems());
  }

  /**
   * Add one empty menu row.
   */
  addItem() {
    const row = this.doc.getElementById("menu-template").content.firstElementChild.cloneNode(true);
    const id = `item-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    for (const input of row.querySelectorAll("input")) {
      input.id = `${id}-${input.dataset.field}`;
    }
    for (const label of row.querySelectorAll("label")) {
      label.htmlFor = `${id}-${label.dataset.field}`;
    }
    row.querySelector("[data-remove]").addEventListener("click", () => {
      row.remove();
      this.labelItems();
    });
    this.entries.append(row);
    this.labelItems();
    row.querySelector("input").focus();
  }

  /**
   * Write the menu rows' labels in the current language, numbered.
   */
  labelItems() {
    const rows = [...this.entries.children];
    rows.forEach((row, index) => {
      for (const label of row.querySelectorAll("label")) {
        label.textContent = `${I18n.t(label.dataset.i18nLabel)} (${I18n.t("join.item", {n: index + 1})})`;
      }
      const remove = row.querySelector("[data-remove]");
      remove.textContent = I18n.t("join.removeItem");
      remove.hidden = rows.length === 1;
    });
  }

  /**
   * Hide the error once the owner edits the form.
   */
  clearError() {
    this.error.hidden = true;
    this.error.textContent = "";
  }

  /**
   * Show an error and focus the field it is about.
   *
   * :param message: The error.
   * :param field: The field to focus, or null.
   * :return: null, so callers can return it.
   */
  fail(message, field) {
    this.error.textContent = message;
    this.error.hidden = false;
    field?.focus();
    return null;
  }

  /**
   * Split a comma-separated list.
   *
   * :param text: The text.
   * :return: The trimmed, non-empty parts.
   */
  static list(text) {
    return String(text).split(",").map((part) => part.trim()).filter(Boolean);
  }

  /**
   * Make a network name from the business name: lowercase letters, digits and _.
   *
   * :param name: The business name.
   * :return: The slug.
   */
  static slug(name) {
    const base = name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
    return /^[a-z]/.test(base) ? base : `usaha_${base}`;
  }

  /**
   * Read and check the form, and make the profile.
   *
   * :return: The profile, or null after showing what to fix.
   */
  profile() {
    const f = this.form.elements;
    const required = [
      ["nama", "join.name"], ["kategori", "join.kind"], ["deskripsi", "join.description"],
      ["kecamatan", "join.district"], ["kabupaten", "join.regency"], ["provinsi", "join.province"],
      ["whatsapp", "join.whatsapp"], ["buka", "join.open"], ["wilayah", "join.areas"], ["pembayaran", "join.payment"],
    ];
    for (const [name, label] of required) {
      if (!String(f[name].value).trim()) {
        return this.fail(I18n.t("join.required", {field: I18n.t(label).toLowerCase()}), f[name]);
      }
    }
    const whatsapp = f.whatsapp.value.replace(/\D/g, "");
    if (!/^62\d{8,13}$/.test(whatsapp)) {
      return this.fail(I18n.t("join.badWhatsapp"), f.whatsapp);
    }
    for (const field of [f.buka, f.tutup]) {
      if (field.value && !/^([01]\d|2[0-3]):[0-5]\d$/.test(field.value)) {
        return this.fail(I18n.t("join.badTime"), field);
      }
    }
    const menu = [];
    const used = new Set();
    const rows = [...this.entries.children];
    for (const [index, row] of rows.entries()) {
      const get = (name) => row.querySelector(`input[data-field=${name}]`);
      const nama = get("nama").value.trim();
      const harga = Number(get("harga").value);
      if (!nama && !get("harga").value && rows.length > 1) {
        continue;
      }
      if (!nama) {
        return this.fail(I18n.t("join.required", {field: I18n.t("join.itemName").toLowerCase()}), get("nama"));
      }
      if (!Number.isInteger(harga) || harga < 1) {
        return this.fail(I18n.t("join.badPrice", {n: index + 1}), get("harga"));
      }
      let id = JoinForm.slug(nama);
      while (used.has(id)) {
        id = `${id}_${used.size + 1}`;
      }
      used.add(id);
      menu.push({
        id: id,
        nama: nama,
        porsi: get("porsi").value.trim() || "1 kotak",
        harga: harga,
        isi: get("isi").value.trim() || null,
      });
    }
    if (menu.length === 0) {
      return this.fail(I18n.t("join.needItem"), rows[0]?.querySelector("input"));
    }
    const numbers = {};
    for (const [name, label] of [["minimal", "join.minimum"], ["lead", "join.lead"]]) {
      const value = f[name].value.trim();
      if (value && (!Number.isInteger(Number(value)) || Number(value) < 1)) {
        return this.fail(I18n.t("join.badNumber", {field: I18n.t(label)}), f[name]);
      }
      numbers[name] = value ? Number(value) : null;
    }
    const nama = f.nama.value.trim();
    const kategori = f.kategori.value.trim();
    return {
      slug: JoinForm.slug(nama),
      nama: nama,
      kategori: kategori,
      kategoriIndeks: [kategori.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")],
      deskripsi: f.deskripsi.value.trim(),
      lokasi: {kecamatan: f.kecamatan.value.trim(), kabupaten: f.kabupaten.value.trim(), provinsi: f.provinsi.value.trim()},
      zonaWaktu: "Asia/Jakarta",
      jamBuka: {buka: f.buka.value, tutup: f.tutup.value || null},
      wilayahAntar: JoinForm.list(f.wilayah.value),
      bisaDiambil: f.ambil.checked,
      pembayaran: JoinForm.list(f.pembayaran.value),
      whatsapp: whatsapp,
      catatanHarga: null,
      menu: menu,
      aturan: {minimalPesan: numbers.minimal, pesanHariSebelumnya: numbers.lead, ongkir: f.ongkir.value.trim() || null},
      contoh: false,
    };
  }

  /**
   * Make the profile and show it with the ways to send it.
   *
   * :param event: The submit event.
   */
  submit(event) {
    event.preventDefault();
    const profile = this.profile();
    if (!profile) {
      return;
    }
    const json = JSON.stringify(profile, null, 2);
    this.json = json;
    this.doc.getElementById("join-json").textContent = json;
    const download = this.doc.getElementById("join-download");
    download.href = URL.createObjectURL(new Blob([json + "\n"], {type: "application/json"}));
    download.download = `${profile.slug}.json`;
    const submit = this.doc.getElementById("join-submit");
    const title = `Pendaftaran usaha: ${profile.nama}`;
    const body = `Profil usaha untuk Pasar Agen (profil/${profile.slug}.json):\n\n\`\`\`json\n${json}\n\`\`\`\n`;
    submit.href = `${this.repo}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
    submit.hidden = !this.repo;
    const result = this.doc.getElementById("join-result");
    result.hidden = false;
    result.focus();
  }

  /**
   * Copy the profile to the clipboard.
   */
  async copy() {
    const status = this.doc.getElementById("join-copied");
    try {
      await navigator.clipboard.writeText(this.json || "");
      status.textContent = I18n.t("join.copied");
    } catch {
      status.textContent = "";
    }
  }
}

if (typeof document !== "undefined" && document.getElementById("join-form")) {
  new JoinForm(document);
}
