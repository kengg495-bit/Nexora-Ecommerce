import type { MetadataRoute } from "next";

// Lets staff install Verity on their phone ("Add to Home screen"). It opens like an app, without the browser bar.
// No offline mode on purpose: orders and stock must always be the latest, so pages always come from the server.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Verity",
    short_name: "Verity",
    description: "Business automation for ecommerce: orders, stock, COD payouts and real profit in one place.",
    start_url: "/businesses",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#433cdf",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
