import type { MetadataRoute } from "next";

/** Installation (écran d'accueil Android / PWA). iOS lit apple-icon.png et appleWebApp. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SCI Pialgo",
    short_name: "Pialgo",
    description: "Espace privé de la SCI Pialgo",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f5f2",
    theme_color: "#f6f5f2",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
