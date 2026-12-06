// Registers the shop page's operations with the agent runtime. agent-manifest.json loads
// this module through "actions.module"; only names in "actions.agentTools" become model
// tools, called website_<name>. Each action wraps a method on App.page, which the page's
// own buttons call too. This module imports toko.js by the same URL index.html loads it.
import { App } from "./toko.js";

/**
 * The shop's actions: one read, two basket writes and the WhatsApp order.
 */
class SiteActions {
  /**
   * Register every action.
   *
   * :param actions: The runtime registry facade with register(definition).
   */
  static registerActions(actions) {
    actions.register(SiteActions.readState());
    actions.register(SiteActions.addToCart());
    actions.register(SiteActions.setQuantities());
    actions.register(SiteActions.sendOrder());
  }

  /**
   * The read: today, the shop's facts, the menu, the basket and the latest order.
   *
   * :return: The action definition.
   */
  static readState() {
    return {
      name: "get_shop_state",
      description: "Read today's date and time, the shop's facts (location, opening hours, delivery areas, pickup, payment, minimum order, lead time, delivery fee, how ordering works, and which rules the owner has not stated), the menu with ids and prices, the basket with its version, and the latest order prepared in this tab. Call it before answering about any of these, and again in each turn that needs it.",
      effect: "read",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => App.page.getState(),
    };
  }

  /**
   * The write that adds boxes of one menu item to the basket.
   *
   * :return: The action definition.
   */
  static addToCart() {
    return {
      name: "add_to_cart",
      description: "Call it only when the visitor asks, with a menu id from website_get_shop_state. Adds a number of boxes of one menu item to the visible basket, keeping the rest. Returns the basket with its new version, or ok false with a reason. Does not order.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id", "jumlah"],
        properties: {
          id: {type: "string", enum: App.toko.menuIds(), description: "Menu id from website_get_shop_state."},
          jumlah: {type: "integer", minimum: 1, maximum: 1000, description: "How many boxes to add."},
        },
      },
      execute: (args) => App.page.addItem(args.id, args.jumlah),
    };
  }

  /**
   * The write that sets exact quantities; 0 removes an item.
   *
   * :return: The action definition.
   */
  static setQuantities() {
    return {
      name: "set_cart_quantities",
      description: "Call it only when the visitor asks to change or remove items. Sets the exact number of boxes of each listed item; 0 removes it; items not listed stay. Returns the basket with its new version, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["items"],
        properties: {
          items: {
            type: "array",
            minItems: 1,
            maxItems: App.toko.menuIds().length,
            description: "One line per item to change.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["id", "jumlah"],
              properties: {
                id: {type: "string", enum: App.toko.menuIds(), description: "Menu id from website_get_shop_state."},
                jumlah: {type: "integer", minimum: 0, maximum: 1000, description: "The new number of boxes; 0 removes it."},
              },
            },
          },
        },
      },
      execute: (args) => App.page.setQuantities(args.items),
    };
  }

  /**
   * The irreversible action that prepares the WhatsApp order for the whole basket.
   *
   * :return: The action definition.
   */
  static sendOrder() {
    return {
      name: "send_whatsapp_order",
      description: "Prepare the WhatsApp order for the whole basket and open WhatsApp with the message filled in. First ask for the date, delivery or pickup, the delivery area and address, and the name; a time and a note only if the visitor wants. In the turn you call it, first call website_get_shop_state and wait for its result: this needs the basket's current version. The browser asks the visitor to confirm. The site checks the date, opening time, area and the shop's own rules and refuses with a reason. Returns the order code and what happens next. The order reaches the shop only when the visitor presses Send in WhatsApp; no payment is taken here.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["tanggal", "cara", "nama", "expectedVersion"],
        properties: {
          tanggal: {type: "string", maxLength: 10, description: "The day of the event as YYYY-MM-DD, worked out from today in website_get_shop_state."},
          jam: {type: "string", maxLength: 5, description: "A time as HH:MM on a 24-hour clock, if the visitor gave one."},
          cara: {type: "string", enum: ["antar", "ambil"], description: "antar for delivery, ambil for pickup, as the visitor chose."},
          wilayah: {type: "string", maxLength: 80, description: "The delivery area, one of the shop's delivery areas. Only for antar."},
          alamat: {type: "string", maxLength: 300, description: "The delivery address the visitor gave. Only for antar."},
          nama: {type: "string", maxLength: 80, description: "The name the visitor gave."},
          catatan: {type: "string", maxLength: 300, description: "A note the visitor wants to add, if any."},
          expectedVersion: {type: "integer", minimum: 0, description: "The latest basket version in this turn."},
        },
      },
      execute: (args) => App.page.placeOrder(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
