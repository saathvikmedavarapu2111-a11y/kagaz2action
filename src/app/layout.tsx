import type { Metadata } from "next";
import {
  Inter,
  JetBrains_Mono,
  Noto_Sans_Devanagari,
  Noto_Sans_Telugu,
} from "next/font/google";
import { SmoothScroll } from "@/components/SmoothScroll";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600"],
  variable: "--font-devanagari",
});

const telugu = Noto_Sans_Telugu({
  subsets: ["telugu"],
  weight: ["400", "500", "600"],
  variable: "--font-telugu",
});

export const metadata: Metadata = {
  title: "Kagaz2Action — Atka kagaz, action mein.",
  description:
    "Turn college fee circulars, electricity bills, and insurance renewal notices into verified deadlines, plain-language flags, and clear next actions.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${devanagari.variable} ${telugu.variable}`}
    >
      <body className="min-h-screen bg-[#FDFBF7] text-[#181512] antialiased">
        <SmoothScroll />
        {children}
      </body>
    </html>
  );
}
