import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { Footer } from "../components/Footer";
import { Navbar } from "../components/Navbar";
import { getGithubStars } from "../lib/github-stars";
import { getNpmDownloads } from "../lib/npm-downloads";
import "./globals.css";

const SITE_URL = "https://stackitcli.vercel.app";
const SITE_NAME = "stackit";
const TAGLINE = "Scaffold full-stack apps in one command — 14 stacks across Node, Bun, Go, Python, Rust, Java, PHP, .NET, Ruby & Expo.";

const display = Space_Grotesk({
  variable: "--f-display",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const sans = Inter({
  variable: "--f-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const mono = JetBrains_Mono({
  variable: "--f-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "stackit — scaffold full-stack apps in one command",
    template: "%s — stackit",
  },
  description:
    "Opinionated full-stack scaffolder. 14 production stacks — MERN, PERN, Hono, Elysia + Drizzle, NestJS, Go Fiber, Go chi + sqlc, Rust Axum, FastAPI, Spring Boot, Laravel 12, .NET 9, Rails 8 and Expo — with validation, auth, Docker and docs.",
  keywords: [
    "scaffolder",
    "mern",
    "pern",
    "hono",
    "elysia",
    "drizzle",
    "go fiber",
    "go chi",
    "sqlc",
    "rust",
    "axum",
    "sqlx",
    "fastapi",
    "nestjs",
    "spring boot",
    "laravel",
    "dotnet",
    "rails",
    "expo",
    "react native",
    "next.js",
    "python",
    "cli",
    "bun",
    "vite",
    "full-stack",
    "project generator",
    "create-stackit-app",
  ],
  authors: [{ name: "stackit" }],
  creator: "stackit",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: "stackit — scaffold full-stack apps in one command",
    description: TAGLINE,
    url: SITE_URL,
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "stackit" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "stackit — scaffold full-stack apps in one command",
    description: TAGLINE,
    images: ["/opengraph-image"],
  },
};

export const viewport: Viewport = {
  themeColor: "#09090b",
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "stackit",
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Any",
  description: TAGLINE,
  url: SITE_URL,
  offers: { "@type": "Offer", price: "0" },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [downloads, stars] = await Promise.all([getNpmDownloads(), getGithubStars()]);

  return (
    <html lang="en" className="dark">
      <body className={`${display.variable} ${sans.variable} ${mono.variable} bg-[#09090b] text-zinc-100`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        <Navbar weeklyDownloads={downloads.weekly} stars={stars} />
        <main>{children}</main>
        <Footer />
        <Analytics />
      </body>
    </html>
  );
}
