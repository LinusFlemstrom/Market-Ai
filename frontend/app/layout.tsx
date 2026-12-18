import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { TestDataProvider } from "@/components/test-data";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "TAGR", template: "%s | TAGR" },
  description: "Photograph a garment or a pair of shoes and see what the second-hand market pays for it.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a
          href="#main"
          className="sr-only z-30 rounded-md bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <TestDataProvider>
          <SiteHeader />
          <main id="main" className="page-content">
            {children}
          </main>
        </TestDataProvider>
      </body>
    </html>
  );
}
