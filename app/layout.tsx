import type { Metadata, Viewport } from "next";
import { Anton, Bodoni_Moda, Caveat, DM_Sans, IBM_Plex_Mono, Pirata_One, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import "./themes.css";

const display = Space_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--display" });
const body = DM_Sans({ subsets: ["latin", "latin-ext"], variable: "--body" });
const hand = Caveat({ subsets: ["latin"], weight: "700", variable: "--hand" });
// Only on some printed frames, so they load when one shows up.
const poster = Anton({ subsets: ["latin", "latin-ext"], weight: "400", variable: "--poster", preload: false });
const serif = Bodoni_Moda({ subsets: ["latin", "latin-ext"], style: ["normal", "italic"], variable: "--serif", preload: false });
const mono = IBM_Plex_Mono({ subsets: ["latin", "latin-ext"], weight: ["500", "700"], variable: "--mono", preload: false });
const blackletter = Pirata_One({ subsets: ["latin"], weight: "400", variable: "--blackletter", preload: false });

export const metadata: Metadata = {
  title: { default: "1 2 3 SMILE! A photobooth for people in different places", template: "%s | 1 2 3 SMILE!" },
  description: "A little photobooth for people, wherever they are. Open a booth, send the link, and take pictures together from separate devices.",
};

export const viewport: Viewport = { themeColor: "#f5f0e7" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={[display, body, hand, poster, serif, mono, blackletter].map((font) => font.variable).join(" ")}>
      <body>{children}</body>
    </html>
  );
}
