import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Principals Connect AI – Global School Leadership Network",
  description:
    "Connecting School Leaders. Empowering Global Education. Networking, jobs, vendors, School ERP and AI for principals worldwide.",
};

export const viewport = { themeColor: "#06305e" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
