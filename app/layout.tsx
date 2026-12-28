import type { Metadata, Viewport } from "next";
import { Caveat, DM_Sans, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import "./themes.css";

const display = Space_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--display" });
const body = DM_Sans({ subsets: ["latin", "latin-ext"], variable: "--body" });
const hand = Caveat({ subsets: ["latin"], weight: "700", variable: "--hand" });

export const metadata: Metadata = {
  title: { default: "1 2 3 SMILE! A photobooth for people in different places", template: "%s | 1 2 3 SMILE!" },
  description: "A little photobooth for people, wherever they are. Open a booth, send the link, and take pictures together from separate devices.",
};

export const viewport: Viewport = { themeColor: "#f5f0e7" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${hand.variable}`}>
      <body>{children}</body>
    </html>
  );
}
