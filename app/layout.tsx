import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/plus-jakarta-sans";
import { PwaRegistrar } from "@/components/offline-status";
import "./globals.css";

export const metadata: Metadata = {
  title: "Surakshit SOS — Local safety, clearly explained",
  description:
    "A hyperlocal safety dashboard for source-aware alerts, community reports, and nearby resources.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className="h-full antialiased">
      <body className="min-h-full">
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
