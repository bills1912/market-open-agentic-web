// Boots the shop's assistant, with this shop's greeting and its WhatsApp order dialog,
// both in the page's language.
import { App } from "./toko.js";
import { AssistantMount } from "./assistant-mount.js";
import { I18n } from "./i18n.js";

/**
 * Give the readable details of the WhatsApp order from the page's own check, or the
 * site's refusal, so no rule is copied here.
 *
 * :param action: The action name.
 * :param args: The action's arguments.
 * :return: Details by label, {refusal}, or {}.
 */
function reviewDetails(action, args) {
  if (action !== "send_whatsapp_order") {
    return {};
  }
  const check = App.page.checkOrder(args);
  if (!check.ok) {
    return {refusal: check.reason};
  }
  const menu = check.lines.map((line) => `${line.jumlah} × ${line.nama} (${line.subtotal})`).join("\n");
  return {
    [I18n.t("shop.dialog.menu")]: menu,
    [I18n.t("shop.dialog.total")]: `${check.totalTeks} · ${check.kotak} ${I18n.t("shop.boxes")}`,
    [I18n.t("shop.dialog.when")]: `${check.tanggalLabel}${check.jam ? `, ${I18n.t("shop.at", {jam: check.jam})}` : ""}`,
    [I18n.t("shop.dialog.method")]: check.cara === "antar"
      ? I18n.t("shop.dialog.deliverTo", {alamat: check.alamat, wilayah: check.wilayah})
      : I18n.t("window.pickup"),
    [I18n.t("shop.dialog.name")]: check.nama,
    [I18n.t("shop.dialog.note")]: check.catatan || "-",
  };
}

/**
 * The confirmation dialog's words for the WhatsApp order.
 *
 * :return: Words per action name.
 */
function dialogs() {
  return {
    send_whatsapp_order: {
      title: I18n.t("shop.dialog.title"),
      sentence: I18n.t("shop.dialog.sentence"),
      confirm: I18n.t("shop.dialog.confirm"),
      decline: I18n.t("shop.dialog.decline"),
    },
  };
}

if (typeof window !== "undefined") {
  await AssistantMount.start({
    greeting: () => I18n.t("shop.greeting"),
    dialogs: dialogs,
    reviewDetails: reviewDetails,
  });
}
