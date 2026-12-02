import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Tilik | Layanan Internal",
    short_name: "Tilik",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f6f5f1",
    theme_color: "#245ea8",
    icons: [
      { src: "/tilik-mark-192.png", sizes: "192x192", type: "image/png" },
      { src: "/tilik-mark-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
