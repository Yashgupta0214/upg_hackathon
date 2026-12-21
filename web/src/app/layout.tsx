import type { Metadata } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import { PwaRegistrar } from "@/components/offline-status";
import "./globals.css";

export const metadata: Metadata = {
  title: "SafeSOS — Local safety, clearly explained",
  description:
    "A hyperlocal safety dashboard for source-aware alerts, community reports, and nearby resources.",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className="h-full antialiased">
      <body className="min-h-full">
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
