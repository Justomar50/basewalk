import type { Metadata } from "next";
import {
  Geist,
  Geist_Mono,
  IBM_Plex_Sans_Arabic,
  Plus_Jakarta_Sans,
  Readex_Pro,
} from "next/font/google";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display-latin",
  display: "swap",
});

const geistSans = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-geist-mono",
  display: "swap",
});

const readexPro = Readex_Pro({
  subsets: ["arabic", "latin"],
  weight: ["500", "600", "700"],
  variable: "--font-readex-arabic",
  display: "swap",
});

const ibmPlexSansArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-arabic",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://basewalk-mauve.vercel.app"
  ),
  title: "Basewalk - Understand any GitHub repo in 5 minutes",
  description:
    "Guided codebase walkthroughs with verified line citations, local setup steps, and one-click ONBOARDING.md export.",
  openGraph: {
    type: "website",
    siteName: "Basewalk",
    title: "Basewalk - Understand any GitHub repo in 5 minutes",
    description:
      "Guided codebase walkthroughs with verified line citations, local setup steps, and one-click ONBOARDING.md export.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Basewalk - Understand any GitHub repo in 5 minutes",
    description:
      "Guided codebase walkthroughs with verified line citations, local setup steps, and one-click ONBOARDING.md export.",
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var k="basewalk-theme";var s=localStorage.getItem(k);var t=(s==="light"||s==="dark")?s:"dark";document.documentElement.setAttribute("data-theme",t);document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.setAttribute("data-theme","dark");}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${geistSans.variable} ${geistMono.variable} ${readexPro.variable} ${ibmPlexSansArabic.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
