// Boots the shop's assistant, with this shop's greeting and its WhatsApp order dialog.
import { App } from "./toko.js";
import { AssistantMount } from "./assistant-mount.js";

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
    "Menu": menu,
    "Total": `${check.totalTeks} · ${check.kotak} kotak`,
    "Untuk": `${check.tanggalLabel}${check.jam ? `, pukul ${check.jam}` : ""}`,
    "Diantar/diambil": check.cara === "antar" ? `Diantar ke ${check.alamat} (${check.wilayah})` : "Diambil sendiri",
    "Nama": check.nama,
    "Catatan": check.catatan || "-",
  };
}

if (typeof window !== "undefined") {
  await AssistantMount.start({
    greeting: `Halo! Saya asisten ${App.toko.profil.nama}. Saya bisa menjelaskan menu, harga, jam buka dan wilayah antar, mengisi keranjang, lalu menyiapkan pesan pesanan lewat WhatsApp untuk Anda.`,
    dialogs: {
      send_whatsapp_order: {
        title: "Siapkan pesanan WhatsApp ini?",
        sentence: "Kami akan menyiapkan pesan pesanan di bawah dan membuka WhatsApp. Pesanan baru sampai ke penjual setelah Anda menekan Kirim di WhatsApp. Pembayaran lewat transfer setelah penjual membalas.",
        confirm: "Siapkan dan buka WhatsApp",
        decline: "Jangan dulu",
      },
    },
    reviewDetails: reviewDetails,
  });
}
