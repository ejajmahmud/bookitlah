import { LoadingProvider } from "@/contexts/LoadingContext";
import type { Metadata } from "next";
import { Urbanist } from "next/font/google";
import "./globals.css";
const urbanist = Urbanist({
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "BookItLah - Bookings, Counter POS & Staff SaaS | Zylax Technologies",
  description:
    "Complete multi-tenant SaaS for sports venues, barbershops, gaming centres, and salons in Malaysia. Bookings, DuitNow/FPX, WhatsApp automation, Counter POS, and LHDN MyInvois.",
  openGraph: {
    title: "BookItLah - Bookings, Counter POS & Staff SaaS",
    description:
      "Multi-tenant SaaS for Malaysian sports venues, barbershops, gaming centres, and salons by Zylax Technologies.",
    siteName: "BookItLah",
    locale: "en_MY",
    type: "website",
  },
};


export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${urbanist.className} antialiased`}>
        <LoadingProvider>
          {children}
        </LoadingProvider>
      </body>
    </html>
  );
}
