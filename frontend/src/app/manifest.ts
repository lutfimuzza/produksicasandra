import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Produksi Casandra — Manajemen Produksi & Konveksi",
    short_name: "Casandra",
    description: "Sistem Manajemen Produksi Baju & Multi-Plant Konveksi",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f8f7f4",
    theme_color: "#0f766e",
    orientation: "portrait-primary",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "192x192", type: "image/svg+xml" },
      { src: "/icon.svg", sizes: "512x512", type: "image/svg+xml" },
    ],
  };
}
