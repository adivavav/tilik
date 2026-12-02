import type { Metadata } from "next";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "./globals.css";
import { AppInstall } from "@/components/app-install";

export const metadata: Metadata = {
  title: "Tilik | Portal Layanan Internal",
  icons: { icon: "/tilik-mark.svg", apple: "/tilik-mark-192.png" },
  description: "Portal tiket layanan internal dengan pemantauan target SLA.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}<AppInstall /></body>
    </html>
  );
}
