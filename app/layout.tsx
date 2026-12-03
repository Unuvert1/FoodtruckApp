import type { Metadata, Viewport } from "next";
import { Big_Shoulders, Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";

const display = Big_Shoulders({
  variable: "--font-display",
  subsets: ["latin"],
  axes: ["opsz"],
});

// The customer-facing headline face (home page, storefront, checkout). The
// vendor dashboard keeps Big Shoulders; see the .street scope in globals.css.
const street = Bricolage_Grotesque({
  variable: "--font-street",
  subsets: ["latin"],
  axes: ["opsz"],
});

const body = Figtree({
  variable: "--font-body",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FoodtruckApp",
  description: "Order ahead from your favorite food truck.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${display.variable} ${street.variable} ${body.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
