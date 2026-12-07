import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MAX → Telegram bridge",
  description: "Public webhook that forwards MAX messages and attachments to Telegram.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
