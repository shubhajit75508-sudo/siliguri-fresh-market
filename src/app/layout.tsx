import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Inter } from "next/font/google";
import { AppProvider } from "@/providers/app-provider";
import { RootSplash } from "@/components/ui/root-splash";
import { ServiceWorker } from "@/components/ui/service-worker";
import { OrganizationSchema, LocalBusinessSchema, WebSiteSchema } from "@/components/seo/schemas";
import { DynamicMeta } from "@/components/seo/dynamic-meta";
import { MetaPixel } from "@/components/analytics/meta-pixel";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const GTM_ID = "GTM-PGVSK2D8";

const siteTitle = "Siliguri Freshmart \u2014 Fresh Market Delivered in Minutes";
const siteDesc = "Premium fresh fish, chicken, mutton, vegetables & essentials delivered to your doorstep in Siliguri. Free delivery on all orders.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://www.siligurifreshmart.com"),
  title: {
    default: siteTitle,
    template: "%s | Siliguri Freshmart",
  },
  description: siteDesc,
  keywords: [
    "Siliguri",
    "fresh fish delivery Siliguri",
    "chicken delivery Siliguri",
    "fish home delivery",
    "chicken home delivery",
    "online grocery Siliguri",
    "fresh meat delivery",
    "mutton delivery Siliguri",
    "vegetables home delivery",
    "quick commerce Siliguri",
    "freshmart",
    "buy fish online",
    "buy chicken online",
  ],
  verification: {
    google: "yypj9B4kzQiGI6eX0_VAJdFfZbUQGfcwY7LNmfOlobI",
  },
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/icon-192x192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Siliguri Freshmart",
  },
  openGraph: {
    title: "Siliguri Freshmart",
    description: siteDesc,
    url: "https://www.siligurifreshmart.com",
    siteName: "Siliguri Freshmart",
    images: [{ url: "https://res.cloudinary.com/dc5fh5afb/image/upload/v1782373060/og-image_uhkk9p.png", width: 1200, height: 630 }],
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Siliguri Freshmart \u2014 Fresh Market Delivered in Minutes",
    description: siteDesc,
    images: ["https://res.cloudinary.com/dc5fh5afb/image/upload/v1782373060/og-image_uhkk9p.png"],
  },
  alternates: {
    canonical: "https://www.siligurifreshmart.com",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#2D7D3A",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={"" + inter.variable + " h-full"}>
      <head>
        <link rel="preconnect" href="https://res.cloudinary.com" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <link rel="preconnect" href="https://images.unsplash.com" />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />
      </head>
      <body className="min-h-full flex flex-col antialiased">
        {/* Google Tag Manager — container tags (GA4, ads, pixels) are configured in the GTM dashboard */}
        <Script id="gtm-script" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`}
        </Script>
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
            title="Google Tag Manager"
          />
        </noscript>
        <OrganizationSchema />
        <LocalBusinessSchema />
        <WebSiteSchema />
        <DynamicMeta />
        <MetaPixel />
        <RootSplash />
        <ServiceWorker />
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
