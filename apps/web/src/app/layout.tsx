import type { Metadata } from "next";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

const GOOGLE_FONTS_STYLESHEET =
  "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700&family=Readex+Pro:wght@500;600;700&display=swap";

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
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link rel="stylesheet" href={GOOGLE_FONTS_STYLESHEET} />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
