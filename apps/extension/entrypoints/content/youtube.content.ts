import { defineContentScript } from "wxt/utils/define-content-script";
import { startDummySitePill } from "../../lib/contentRunner.js";

export default defineContentScript({
  matches: ["*://*.youtube.com/*"],
  runAt: "document_start",
  main() {
    void startDummySitePill("youtube.com");
  },
});
