import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Providers from "@/components/providers";
import { getSiteUrl } from "@/lib/site";
import { cn } from "@/lib/utils";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

function getOrigin(url?: string): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  applicationName: "FeelAI",
  category: "AI dating",
  title: {
    default: "FeelAI - AI Dating App for Virtual Companions",
    template: "%s | FeelAI",
  },
  description:
    "FeelAI is an AI dating app for discovering AI girlfriends, AI boyfriends, virtual companions, and immersive AI chat experiences.",
  keywords: [
    "ai dating",
    "ai dating app",
    "ai companions",
    "ai friends",
    "ai girlfriend",
    "ai boyfriend",
    "ai chat",
    "virtual companion",
    "roleplay chat",
  ],
  openGraph: {
    title: "FeelAI - AI Dating App for Virtual Companions",
    description:
      "Discover AI girlfriends, AI boyfriends, and virtual companions built for dating, roleplay, and always-on chats.",
    siteName: "FeelAI",
    type: "website",
    images: [
      {
        url: "/app-logo.png",
        alt: "FeelAI app logo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "FeelAI - AI Dating App for Virtual Companions",
    description:
      "Discover AI girlfriends, AI boyfriends, and virtual companions built for dating, roleplay, and always-on chats.",
    images: ["/app-logo.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const convexOrigin = getOrigin(process.env.NEXT_PUBLIC_CONVEX_URL);
  const cdnOrigin = getOrigin(process.env.NEXT_PUBLIC_CDN_BASE_URL);

  return (
    <html
      lang="en"
      className={cn("dark font-sans", inter.variable)}
      suppressHydrationWarning
    >
      <head>
        {convexOrigin ? (
          <link rel="preconnect" href={convexOrigin} crossOrigin="anonymous" />
        ) : null}
        {cdnOrigin ? (
          <link rel="preconnect" href={cdnOrigin} crossOrigin="anonymous" />
        ) : null}
      </head>
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
