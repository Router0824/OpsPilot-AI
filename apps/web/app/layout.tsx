import type { Metadata } from "next";
import { Inter, Manrope } from "next/font/google";
import { AppProvider } from "@/components/AppProvider";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-display" });

export const metadata: Metadata = {
  title: "OpsPilot AI — Team operations workspace",
  description: "Review meeting outcomes, assign tasks, and track decisions and risks in one workspace.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body className={`${inter.variable} ${manrope.variable}`}><AppProvider>{children}</AppProvider></body>
    </html>
  );
}
