import type { Metadata } from "next";
import { Dancing_Script, Geist, Geist_Mono, Playfair_Display } from "next/font/google";
import "./globals.css";
import { AuthProvider } from '@/context/AuthContext';
import "react-toastify/dist/ReactToastify.css";
import { ToastContainer } from "react-toastify";
import SiteFooter from "@/components/marketing/SiteFooter";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Tailwind's font-serif is Playfair Display; load it so it doesn't fall back.
const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
});

// The "Romantic" theme typeface on wedding sites.
const script = Dancing_Script({
  variable: "--font-script",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "WedDesigner · Your wedding website and guest app",
  description: "Build a wedding website and a guest app together: schedule, RSVPs by event, wedding party, travel and more.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${playfair.variable} ${script.variable} antialiased flex flex-col min-h-screen`}
      >
        <AuthProvider>
          <ToastContainer position="bottom-right" autoClose={3000} />

          {/* Main content */}
          <main className="flex-1">{children}</main>

          <SiteFooter />
        </AuthProvider>
      </body>
    </html>
  );
}
