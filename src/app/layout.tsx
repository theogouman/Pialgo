import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SCI Pialgo",
  description: "Espace privé de la SCI Pialgo",
  robots: { index: false, follow: false },
  // Icônes : src/app/icon.svg, favicon.ico et apple-icon.png (conventions Next) ;
  // manifest.ts pour l'installation. Sur iPhone, « Sur l'écran d'accueil » donne « Pialgo ».
  appleWebApp: { capable: true, title: "Pialgo", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f6f5f2",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
