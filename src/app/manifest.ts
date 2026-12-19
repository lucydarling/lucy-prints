import type { MetadataRoute } from "next";

// Makes the Photo Lab installable ("Add to Home Screen"). Deliberately NO
// service worker: the upload/crop/HEIC pipeline depends on fetch() of blob:
// and data: URLs, and a worker sitting in front of those can silently break
// it. Nothing here caches requests. start_url is the home page, tagged with
// UTMs so installed launches show in entry-source tracking, so a returning
// customer lands on the normal home page; saved books still come back through
// their emailed /resume links.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lucy Darling Photo Lab",
    short_name: "Photo Lab",
    description:
      "Get your photos print-ready for every page of your Lucy Darling book.",
    start_url: "/?utm_source=pwa&utm_medium=home_screen",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFFFFF",
    theme_color: "#FAB8A9",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
