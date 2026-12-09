import type { ReactNode } from "react";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReelRahi — Make short videos that sound like you",
  description: "Turn your ideas into short videos in your voice and language.",
  openGraph: {
    siteName: "ReelRahi",
    title: "ReelRahi — Make short videos that sound like you",
    description:
      "Turn your ideas into short videos in your voice and language.",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "ReelRahi — Make short videos that sound like you",
    description:
      "Turn your ideas into short videos in your voice and language.",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
