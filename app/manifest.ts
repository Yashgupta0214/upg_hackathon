import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Surakshit SOS Local Safety",
    short_name: "Surakshit SOS",
    description: "Local safety information, reports, and resources.",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f7f5",
    theme_color: "#d83c27",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
