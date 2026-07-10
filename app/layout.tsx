import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GLYPHSHIFT — The Endless Symbol Puzzle",
  description:
    "Rotate a five-symbol gate, catch every matching glyph, and survive the accelerating endless shift.",
  applicationName: "GLYPHSHIFT",
  openGraph: {
    title: "GLYPHSHIFT",
    description: "Shift the row. Catch the match. Chase a longer run.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
