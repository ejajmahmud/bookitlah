import type { Metadata, Viewport } from "next";
import { Urbanist } from "next/font/google";
import "./globals.css";

const urbanist = Urbanist({ subsets: ["latin"], display: "swap", variable: "--font-urbanist" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "https://www.bookitlah.my"),
  title: { default: "BookItLah - Bookings, counter sales and staff in one system", template: "%s | BookItLah" },
  description:
    "Online booking, counter POS, staff and inventory for sports venues, barbershops, gaming centres and salons in Malaysia. By Zylax Technologies.",
  authors: [{ name: "Zylax Technologies" }],
  creator: "Zylax Technologies",
  publisher: "Zylax Technologies",
  appleWebApp: { capable: true, title: "BookItLah", statusBarStyle: "default" },
  openGraph: {
    title: "BookItLah",
    description: "Bookings, counter sales and staff in one system. By Zylax Technologies, Kuala Lumpur.",
    siteName: "BookItLah",
    locale: "en_MY",
    type: "website",
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#2563eb" };

// Applies the saved theme before paint. Light is the default.
const themeScript = `try{if(localStorage.getItem('bkl-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={urbanist.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
