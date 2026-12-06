// The open index shares its search with every agent site: the registry is public.
import { REGISTRY } from "../registry.js";
import { Indeks } from "../indeks-logic.js";

/**
 * Register the shared search.
 *
 * :param actions: The runtime registry facade with register(definition).
 */
export function registerActions(actions) {
  actions.register({
    name: "search_businesses",
    description: "Search the open index of small businesses that publish their own agent network, by category, delivery area and words. Returns each match's name, kind, location, delivery areas, page link and agent network URL, and whether it is a sample shop. Changes nothing.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        kategori: {type: "string", maxLength: 40, description: "A category tag, such as nasi-kotak."},
        wilayah: {type: "string", maxLength: 80, description: "The area the visitor needs delivery to."},
        kata: {type: "string", maxLength: 80, description: "Words to find."},
      },
    },
    execute: (args) => new Indeks(REGISTRY).cari(args),
  });
}
