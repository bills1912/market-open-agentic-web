// Boots the shopping agent. It has no irreversible actions of its own: an order is made
// at the shop the visitor picks, in that shop's own window, after its own confirmation.
import { AssistantMount } from "./assistant-mount.js";

if (typeof window !== "undefined") {
  await AssistantMount.start({
    greeting: "Halo! Ceritakan kebutuhan Anda, misalnya \"50 nasi kotak untuk rapat Kamis depan, antar ke Gunungsitoli\". Saya cari toko di indeks terbuka, tanya agen tiap toko (dengan izin Anda), bandingkan penawarannya di halaman, lalu bantu memesan ke toko pilihan Anda lewat WhatsApp.",
    dialogs: {},
    reviewDetails: () => ({}),
  });
}
