// Mounts the browser runtime in a page's assistant section, with a confirmation dialog
// written for the visitor and the runtime's consent card for partner sites. Shared by
// the shop pages, the open index and the shopping agent. Adapted from the agentify-website
// skill's templates/site.js (Apache 2.0).
import { ChatFollow } from "./chat-follow.js";
import { I18n } from "./i18n.js";

/**
 * Boots the runtime and owns the page's own confirmation dialog.
 */
export class AssistantMount {
  /**
   * Boot the runtime and report the result in the status line.
   *
   * :param config: greeting() (the first chat message once the model is ready),
   *   dialogs() (words per irreversible action name, in the page's language) and
   *   reviewDetails(action, args) returning details by label or {refusal}.
   * :return: The runtime engine, or null when boot failed.
   */
  static async start(config) {
    AssistantMount.config = config;
    const status = document.querySelector("#assistant-status");
    status.textContent = I18n.t("assistant.loading");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      ChatFollow.start(document.querySelector("#agent-app"));
      AssistantMount.showStatus();
      I18n.onChange(AssistantMount.showStatus);
      return booted.engine;
    } catch (error) {
      status.textContent = I18n.t("assistant.failed");
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Say in the status line whether the assistant is ready, paid for by the site, or
   * waiting for a key, and greet the visitor in the page's language once it is ready.
   */
  static showStatus() {
    const engine = AssistantMount.engine;
    const status = document.querySelector("#assistant-status");
    if (!engine || !status) {
      return;
    }
    const hasKey = Boolean(engine.byokKey) && engine.byokKey !== "demo";
    const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && !hasKey;
    if (needsKey) {
      status.textContent = I18n.t("assistant.needsKey");
      return;
    }
    status.textContent = I18n.t(engine.publisherFundedLLM && !hasKey ? "assistant.readyDemo" : "assistant.ready");
    const messages = document.querySelectorAll("#ns-msgs .ns-msg");
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first && messages.length === 1) {
      first.textContent = AssistantMount.config.greeting();
    }
  }

  /**
   * Ask the visitor to confirm actions. This page's own actions listed in dialogs get
   * this page's dialog, after the site's own check; anything else, such as a partner
   * site's action, gets the runtime's dialog.
   *
   * :param items: The actions waiting, each with action, origin, effect and arguments.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason when its check refuses, or when a chat form bundles
   *   one of this page's dialog actions with others.
   */
  static async review(items) {
    const dialogs = AssistantMount.config.dialogs();
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(dialogs, item.action)) {
          throw new Error(I18n.t("assistant.onlyAlone", {action: dialogs[item.action].confirm}));
        }
      }
    }
    let confirmed = false;
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(dialogs, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Show the runtime's consent card for a partner site, focus it, then give focus back.
   *
   * :param info: What the card shows.
   * :return: "allow", "always" or "decline".
   */
  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (title) {
      card.setAttribute("role", "group");
      card.setAttribute("aria-label", title.textContent);
      const active = document.activeElement;
      if (!active || active === document.body || active.closest("#agent-app")) {
        title.tabIndex = -1;
        title.focus();
      }
    }
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Work out the dialog's words, readable details and exact call for one action.
   *
   * :param item: The action waiting for confirmation.
   * :return: The dialog content, with the site's refusal if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.config.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.config.dialogs()[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Open the confirmation dialog: a question, a sentence, the details, the exact call
   * under the technical details, and two buttons named after what they do.
   *
   * :param content: The dialog content.
   * :param resolve: Receives true when the visitor confirms.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = I18n.t("assistant.technical");
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirm");
    });
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Put focus back in the chat input when it fell to the page body.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}
