import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Ottodot Trial Booking",
  description: "Book a trial class and manage rosters",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <div className="min-h-screen flex flex-col">
          <header className="border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 sticky top-0 z-10">
            <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
              <Link href="/" className="font-semibold tracking-tight">
                Ottodot <span className="text-neutral-400 font-normal">Trials</span>
              </Link>
              <nav className="flex gap-6 text-sm">
                <Link
                  href="/"
                  className="text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white"
                >
                  Book a trial
                </Link>
                <Link
                  href="/admin"
                  className="text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white"
                >
                  Admin
                </Link>
              </nav>
            </div>
          </header>
          <div className="flex-1 bg-neutral-50 dark:bg-neutral-900">
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
