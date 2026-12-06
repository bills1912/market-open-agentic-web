// Boots the shopping agent. It has no irreversible actions of its own: an order is made
// at the shop the visitor picks, in that shop's own window, after its own confirmation.
import { AssistantMount } from "./assistant-mount.js";
import { I18n } from "./i18n.js";

if (typeof window !== "undefined") {
  await AssistantMount.start({
    greeting: () => I18n.t("buyer.greeting"),
    dialogs: () => ({}),
    reviewDetails: () => ({}),
  });
}
