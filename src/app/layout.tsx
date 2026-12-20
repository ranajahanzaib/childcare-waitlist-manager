import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Waitlist, Managed",
  description: "A childcare coordination workspace",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
