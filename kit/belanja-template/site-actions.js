// The shopping agent's own actions: find shops in the open index, read the page, and
// show or clear the offers table. Orders are made at each shop, through its own window.
import { App } from "./belanja.js";

/**
 * Register the shopping agent's actions.
 *
 * :param actions: The runtime registry facade with register(definition).
 */
export function registerActions(actions) {
  actions.register({
    name: "get_page_state",
    description: "Read today's date and time, the visitor's request and offers shown on the page, and the shops this assistant can ask with their partner tool names and page links. Call it before working out dates.",
    effect: "read",
    inputSchema: {type: "object", properties: {}, additionalProperties: false},
    execute: () => App.page.getState(),
  });
  actions.register({
    name: "find_shops",
    description: "Find shops in the open index by category and the area the visitor needs delivery to. Returns today's date and each match with its name, location, delivery areas, page link, whether it is a sample shop, and alatMitra: the partner tool that asks that shop, or null when this site cannot ask it. Call it first for any shopping request.",
    effect: "read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        kategori: {type: "string", maxLength: 40, description: "A category tag, such as nasi-kotak or katering."},
        wilayah: {type: "string", maxLength: 80, description: "Where the visitor needs delivery, such as Gunungsitoli."},
        kata: {type: "string", maxLength: 80, description: "Words to find, such as rendang. Usually leave it out."},
      },
    },
    execute: (args) => App.page.findShops(args),
  });
  actions.register({
    name: "save_offers",
    description: "Call it after asking the shops, to show their offers side by side on the page. Use only facts from the shops' replies; write \"tidak disebut\" for a fact a shop did not give. Replaces the table.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["permintaan", "penawaran"],
      properties: {
        permintaan: {type: "string", maxLength: 160, description: "The visitor's request in a few words, such as 50 nasi kotak, Kamis 10 Desember, antar ke Gunungsitoli."},
        penawaran: {
          type: "array",
          minItems: 1,
          maxItems: 6,
          description: "One row per shop that answered.",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["toko"],
            properties: {
              toko: {type: "string", maxLength: 80, description: "The shop's name."},
              halaman: {type: "string", maxLength: 200, description: "The shop's page link from find_shops."},
              menu: {type: "string", maxLength: 200, description: "The menu items that fit, as the shop named them."},
              hargaSatuan: {type: "string", maxLength: 80, description: "Price per box as the shop gave it."},
              perkiraanTotal: {type: "string", maxLength: 80, description: "Price per box times boxes, before delivery."},
              bisaTanggalItu: {type: "string", maxLength: 120, description: "Whether the shop can do that date, with its rule."},
              syarat: {type: "string", maxLength: 200, description: "Minimum order, lead time, payment."},
              ongkir: {type: "string", maxLength: 120, description: "Delivery to the visitor's area and its fee."},
            },
          },
        },
      },
    },
    execute: (args) => App.page.saveOffers(args),
  });
  actions.register({
    name: "clear_offers",
    description: "Call it only when the visitor asks to clear the offers table.",
    effect: "write",
    inputSchema: {type: "object", properties: {}, additionalProperties: false},
    execute: () => App.page.clearOffers(),
  });
}
