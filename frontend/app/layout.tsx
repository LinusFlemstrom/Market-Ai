import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { TestDataProvider } from "@/components/test-data";
import { AppSetup } from "@/features/install/app-setup";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "TAGR", template: "%s | TAGR" },
  description: "Photograph a garment or a pair of shoes and see what the second-hand market pays for it.",
  applicationName: "TAGR",
  appleWebApp: { title: "TAGR" },
  // iPhones would turn long numbers, such as prices, into phone links.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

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
          <AppSetup />
        </TestDataProvider>
      </body>
    </html>
  );
}
