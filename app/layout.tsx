import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Groovebox — Make a beat in your browser",
  description:
    "A free, no-signup 16-step browser groovebox. Tap a beat on the grid, add a scale-locked melody, press play — it grooves instantly.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" style={{ height: "100%" }}>
      <body style={{ height: "100%", margin: 0, overflow: "hidden" }}>
        {children}
      </body>
    </html>
  );
}
