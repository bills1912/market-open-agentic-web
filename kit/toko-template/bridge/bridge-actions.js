// What this shop shares with other agent sites, through its action bridge.
// bridge/agent-manifest.json loads this module in a hidden frame that has no shop page,
// so it reads the profile and the shop's rules directly, never page state.
import { PROFIL } from "../profil.js";
import { Toko } from "../toko-logic.js";
import { I18n } from "../i18n.js";
import { PesanWindow } from "./pesan-window.js";

/**
 * One public read, shared with every site, and the WhatsApp order window, shared only
 * with the shopping agents the owner lists in profil.js (pemanggilPesanan).
 */
class BridgeActions {
  /**
   * Register the shared read and the order window.
   *
   * :param actions: The runtime registry facade with register(definition).
   */
  static registerActions(actions) {
    actions.register(BridgeActions.readState());
    if ((PROFIL.pemanggilPesanan || []).length > 0) {
      actions.register(PesanWindow.definition());
    }
  }

  /**
   * The shared read. It returns only what the public page shows, so any site may call it.
   *
   * :return: The action definition.
   */
  static readState() {
    return {
      name: "get_shop_state",
      description: "Read today's date and time, the shop's public facts (location, opening hours, delivery areas, pickup, payment, minimum order, lead time, delivery fee, how ordering works, and which rules the owner has not stated), the menu with ids and prices, and this shop's page link. Changes nothing. Call it before answering about any of these.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: BridgeActions.read,
    };
  }

  /**
   * Read the shop's public facts and menu.
   *
   * :return: Today, the facts with the page link, and the menu.
   */
  static read() {
    const toko = new Toko(PROFIL, I18n.current);
    return {
      hariIni: toko.hariIni(),
      toko: {...toko.fakta(), tautanHalaman: new URL("../", import.meta.url).href},
      menu: toko.menuState(),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
