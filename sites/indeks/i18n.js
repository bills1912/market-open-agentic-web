// The page's language, Indonesian or English, with an ID | EN switch in the top bar.
// The choice comes from ?lang=, then the visitor's earlier choice on this site, then the
// browser's language. Elements with data-i18n take their text from strings.js;
// data-i18n-attr="placeholder:key" sets attributes. Modules that render text themselves
// listen with I18n.onChange.
import { STRINGS } from "./strings.js";

/**
 * The current language and the text lookups.
 */
export class I18n {
  /**
   * The storage key for the visitor's choice.
   */
  static KEY = "pasar-agen-bahasa";

  /**
   * The current language, "id" or "en".
   */
  static lang = I18n.detect();

  /**
   * Gives the values for {name} marks in page text, such as the shop's name.
   */
  static vars = () => ({});

  /**
   * Functions to call after the language changes.
   */
  static listeners = [];

  /**
   * Work out the starting language.
   *
   * :return: "id" or "en".
   */
  static detect() {
    if (typeof document === "undefined") {
      return "id";
    }
    try {
      const asked = new URLSearchParams(location.search).get("lang");
      if (asked === "id" || asked === "en") {
        return asked;
      }
    } catch {
      // Ignore.
    }
    try {
      const saved = localStorage.getItem(I18n.KEY);
      if (saved === "id" || saved === "en") {
        return saved;
      }
    } catch {
      // Storage can be unavailable; fall through.
    }
    return String(navigator.language || "").toLowerCase().startsWith("id") ? "id" : "en";
  }

  /**
   * Give the current language. Pass it as a function to modules that need it later.
   *
   * :return: "id" or "en".
   */
  static current() {
    return I18n.lang;
  }

  /**
   * Give one text in the current language, with its values filled in.
   *
   * :param key: The text key in strings.js.
   * :param values: Values for its {name} marks; the page's vars by default.
   * :return: The text.
   */
  static t(key, values = null) {
    const table = STRINGS[I18n.lang] || STRINGS.id;
    const text = table[key] ?? STRINGS.id[key] ?? key;
    const filled = {...I18n.vars(), ...(values || {})};
    return text.replace(/\{(\w+)\}/g, (all, name) => String(filled[name] ?? all));
  }

  /**
   * Put the current language's text into every marked element.
   *
   * :param root: Where to look; the whole document by default.
   */
  static apply(root = document) {
    document.documentElement.lang = I18n.lang;
    for (const element of root.querySelectorAll("[data-i18n]")) {
      element.textContent = I18n.t(element.dataset.i18n);
    }
    for (const element of root.querySelectorAll("[data-i18n-attr]")) {
      for (const pair of element.dataset.i18nAttr.split(";")) {
        const [attribute, key] = pair.split(":");
        element.setAttribute(attribute.trim(), I18n.t(key.trim()));
      }
    }
    for (const button of document.querySelectorAll("#lang-toggle button")) {
      button.setAttribute("aria-pressed", String(button.dataset.lang === I18n.lang));
    }
  }

  /**
   * Switch the language, remember it, and redraw the page.
   *
   * :param lang: "id" or "en".
   */
  static set(lang) {
    if (lang !== "id" && lang !== "en") {
      return;
    }
    I18n.lang = lang;
    try {
      localStorage.setItem(I18n.KEY, lang);
    } catch {
      // The choice then lasts for this page only.
    }
    I18n.apply();
    for (const listener of I18n.listeners) {
      listener(lang);
    }
  }

  /**
   * Call a function after each language change.
   *
   * :param listener: The function, given the new language.
   */
  static onChange(listener) {
    I18n.listeners.push(listener);
  }

  /**
   * Show the ID | EN switch in #lang-toggle and apply the language.
   */
  static start() {
    const box = document.getElementById("lang-toggle");
    if (box && !box.childElementCount) {
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", "Bahasa / Language");
      for (const [code, label] of [["id", "ID"], ["en", "EN"]]) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.lang = code;
        button.textContent = label;
        button.lang = code;
        button.title = code === "id" ? "Bahasa Indonesia" : "English";
        button.addEventListener("click", () => I18n.set(code));
        box.append(button);
      }
    }
    I18n.apply();
  }
}
