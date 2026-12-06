import { defineContentScript } from "wxt/utils/define-content-script";
import { startDummySitePill } from "../../lib/contentRunner.js";

export default defineContentScript({
  matches: ["*://*.instagram.com/*"],
  runAt: "document_start",
  main() {
    void startDummySitePill("instagram.com");
  },
});
