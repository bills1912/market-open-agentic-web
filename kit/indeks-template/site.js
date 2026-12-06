// Boots the open index's assistant. The index has no irreversible actions.
import { AssistantMount } from "./assistant-mount.js";

if (typeof window !== "undefined") {
  await AssistantMount.start({
    greeting: "Halo! Saya bisa mencari usaha kecil di indeks terbuka ini menurut kategori, wilayah antar atau kata kunci, lalu memberi tautan halaman dan alamat jaringan agennya.",
    dialogs: {},
    reviewDetails: () => ({}),
  });
}
