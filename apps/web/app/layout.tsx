import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://scrollrot.app"),
  title: "ScrollRot — Break the Loop",
  description:
    "Strip dopamine traps, watch feeds physically rot as your daily budget runs out, and print your doomscroll receipt.",
  openGraph: {
    title: "ScrollRot — Break the Loop",
    description:
      "Your feed physically rots as your daily budget runs out. Local-first extension + viral receipt.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "ScrollRot — Break the Loop",
    description: "Print your #MyScrollReceipt and break the doomscroll loop.",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#111111] text-[#FAF9F6] antialiased">{children}</body>
    </html>
  );
}
