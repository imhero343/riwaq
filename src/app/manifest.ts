import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

// The site address is only known when the server runs, not while it is built.
export const dynamic = "force-dynamic";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "رِواق — منصة المناهج الحوزوية",
    short_name: "رِواق",
    description:
      "منصة علمية تفاعلية للمناهج والكتب الحوزوية مع وضع الدراسة والفهرست والاختبارات والـ PDF.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    dir: "rtl",
    lang: "ar",
    background_color: "#0A1F3E",
    theme_color: "#0A1F3E",
    categories: ["education", "books", "reference"],
    // Lets the site ask the browser whether this app is already installed.
    related_applications: [
      { platform: "webapp", url: new URL("/manifest.webmanifest", siteUrl()).href },
    ],
    prefer_related_applications: false,
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "شجرة المناهج والمراحل",
        short_name: "المناهج",
        url: "/tree",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "البحث في الكتب",
        short_name: "البحث",
        url: "/search",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "التحفة السنية",
        short_name: "التحفة السنية",
        url: "/books/al-tuhfa-al-saniyya",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
