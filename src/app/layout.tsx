import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CVE Scope - Dependency Vulnerability Analyzer",
  description:
    "Upload a dependency file or paste packages and instantly visualize every known CVE for the exact versions you depend on. Powered live by the NIST NVD API.",
  keywords: [
    "CVE",
    "NVD",
    "NIST",
    "vulnerability scanner",
    "dependency check",
    "SBOM",
    "security",
  ],
  authors: [{ name: "CVE Scope" }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
