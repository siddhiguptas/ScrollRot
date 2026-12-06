import { defineContentScript } from "wxt/utils/define-content-script";
import { startDummySitePill } from "../../lib/contentRunner.js";

export default defineContentScript({
  matches: ["*://*.tiktok.com/*"],
  runAt: "document_start",
  main() {
    void startDummySitePill("tiktok.com");
  },
});
