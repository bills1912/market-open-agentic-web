// Boots the open index's assistant. The index has no irreversible actions.
import { AssistantMount } from "./assistant-mount.js";
import { I18n } from "./i18n.js";

if (typeof window !== "undefined") {
  await AssistantMount.start({
    greeting: () => I18n.t("index.greeting"),
    dialogs: () => ({}),
    reviewDetails: () => ({}),
  });
}
