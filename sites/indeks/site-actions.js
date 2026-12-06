// The open index's actions: one read search, and one write that shows a search on the page.
import { App } from "./indeks.js";

/**
 * The input schema shared by the search and the page filter.
 */
const QUERY = {
  type: "object",
  additionalProperties: false,
  properties: {
    kategori: {type: "string", maxLength: 40, description: "A category tag, such as nasi-kotak or katering. Leave it out for all."},
    wilayah: {type: "string", maxLength: 80, description: "The area the visitor needs delivery to, such as Gunungsitoli. Leave it out for all."},
    kata: {type: "string", maxLength: 80, description: "Words to find in the name, kind or description. Leave it out for all."},
  },
};

/**
 * Register the index's actions.
 *
 * :param actions: The runtime registry facade with register(definition).
 */
export function registerActions(actions) {
  actions.register({
    name: "search_businesses",
    description: "Search the open index of small businesses that publish their own agent network, by category, delivery area and words. Returns each match's name, kind, location, delivery areas, page link and agent network URL, whether it is a sample shop, the categories that exist, and how the list is ordered. Changes nothing.",
    effect: "read",
    inputSchema: QUERY,
    execute: (args) => App.page.search(args),
  });
  actions.register({
    name: "show_on_page",
    description: "Call it only when the visitor asks to see the list on the page. Filters the page's list the same way as search_businesses. Returns the same result.",
    effect: "write",
    inputSchema: QUERY,
    execute: (args) => App.page.show(args),
  });
}
