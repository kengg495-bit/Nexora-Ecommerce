import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Verity", template: "%s · Verity" },
  description: "One business platform for Filipino companies: sales, orders, COD remittances, costs and team in one place, with profit you can trust.",
  // Installed on an iPhone home screen: opens full screen with the Verity name.
  appleWebApp: { capable: true, title: "Verity", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#433cdf" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
