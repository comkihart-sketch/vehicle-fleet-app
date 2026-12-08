import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ระบบบริหารจัดการแผนกยานยนต์ | Fleet & Trip Manager",
  description:
    "เว็บแอพสำหรับแผนกยานยนต์ จัดแผนการเดินรถ ติดตามตำแหน่งรถเรียลไทม์ และบันทึกเลขไมล์ 3 ขั้นตอน",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-slate-100 text-slate-900">{children}</body>
    </html>
  );
}
