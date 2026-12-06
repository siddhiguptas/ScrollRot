"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { trackWebEvent } from "../lib/analytics";

type DeviceKind = "mobile" | "firefox" | "chromium";

export function GetSmartClient() {
  const [device, setDevice] = useState<DeviceKind>("chromium");
  const [qrSvg, setQrSvg] = useState<string>("");
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    const ua = navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod|android|mobile/.test(ua)) {
      setDevice("mobile");
    } else if (ua.includes("firefox")) {
      setDevice("firefox");
    } else {
      setDevice("chromium");
    }

    void QRCode.toString("https://scrollrot.app/get", {
      type: "svg",
      color: { dark: "#111111", light: "#FAF9F6" },
      margin: 2,
      width: 168,
    }).then(setQrSvg);
  }, []);

  const handleMobileShare = async () => {
    trackWebEvent("get_clicked", { channel: "mobile_share" });
    const url = "https://scrollrot.app/get";
    if (navigator.share) {
      try {
        await navigator.share({
          title: "ScrollRot — Break the loop",
          text: "Install ScrollRot on desktop (Chrome/Brave/Edge/Arc/Firefox) to stop doomscrolling:",
          url,
        });
        setShareNote("Shared link to your desktop!");
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareNote("Copied scrollrot.app/get — paste it on your desktop browser.");
    } catch {
      setShareNote("Open scrollrot.app/get on your desktop browser.");
    }
  };

  return (
    <div className="space-y-6">
      {device === "mobile" ? (
        <section className="rounded-xl border-2 border-[#FAF9F6] bg-[#18181B] p-6 space-y-4">
          <p className="font-mono text-xs uppercase tracking-widest text-amber-300">
            On Your Phone Right Now
          </p>
          <h2 className="text-xl font-bold">
            ScrollRot works on laptop browsers — send yourself the link in 1 tap.
          </h2>
          <button
            type="button"
            onClick={() => void handleMobileShare()}
            className="w-full rounded border-2 border-[#FAF9F6] bg-[#B91C1C] py-3 font-mono text-sm font-bold text-white cursor-pointer"
          >
            Send Link to Your Laptop
          </button>
          {shareNote && <p className="font-mono text-xs text-emerald-400">{shareNote}</p>}

          <div className="pt-3 border-t border-dashed border-zinc-700 flex flex-col items-center gap-3">
            <p className="text-xs text-zinc-300">Or scan this QR code from your desktop:</p>
            {qrSvg && (
              <div
                aria-label="QR code for scrollrot.app/get"
                className="rounded border-2 border-[#FAF9F6] bg-[#FAF9F6] p-2"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            )}
          </div>
        </section>
      ) : (
        <section className="rounded-xl border-2 border-[#FAF9F6] bg-[#18181B] p-6 space-y-4">
          <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">
            Ready for Your Laptop Browser
          </p>
          <h2 className="text-xl font-bold">
            Add ScrollRot to Chrome, Brave, Edge, Arc, or Firefox
          </h2>
          <div className="flex flex-wrap gap-3">
            <a
              href="https://chromewebstore.google.com/"
              target="_blank"
              rel="noreferrer"
              onClick={() => trackWebEvent("get_clicked", { channel: "chrome_web_store" })}
              className="rounded border-2 border-[#FAF9F6] bg-[#B91C1C] px-4 py-2.5 font-mono text-xs font-bold text-white"
            >
              Add to Chrome / Edge / Brave
            </a>
            <a
              href="https://addons.mozilla.org/"
              target="_blank"
              rel="noreferrer"
              onClick={() => trackWebEvent("get_clicked", { channel: "firefox_amo" })}
              className="rounded border-2 border-[#FAF9F6] bg-[#FAF9F6] px-4 py-2.5 font-mono text-xs font-bold text-[#111111]"
            >
              Add to Firefox
            </a>
          </div>
          <p className="text-xs text-zinc-400">
            Free, private, and no sign-up required. Everything stays on your device.
          </p>
        </section>
      )}

      <section className="rounded-xl border border-zinc-700 bg-zinc-950 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-bold">On your phone right now?</p>
          <p className="text-xs text-zinc-400">
            Print your Screen Time receipt with zero extension install.
          </p>
        </div>
        <Link
          href="/r/demo"
          className="rounded border border-[#FAF9F6] px-3.5 py-2 font-mono text-xs font-bold"
        >
          Print Receipt →
        </Link>
      </section>
    </div>
  );
}
