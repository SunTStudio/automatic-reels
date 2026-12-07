import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Reel Studio — Auto Video & Template Generator",
  description: "Generate 9:16 Reels from documentation video folders with live preview",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="antialiased bg-zinc-950 text-zinc-100">{children}</body>
    </html>
  );
}

