import type { Metadata, Viewport } from "next";
import { Outfit, Fraunces } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/app-shell";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/components/auth-provider";
import { RouteGuard } from "@/components/route-guard";

const outfit = Outfit({
  subsets: ["latin", "latin-ext", "cyrillic"],
  variable: "--font-outfit",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin", "latin-ext"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Ирц бүртгэл — AI нүүр таних",
  description:
    "Багш нар сурагчдынхаа ирцийг зураг дарж хиймэл оюуныг ашиглан автомат бүртгэдэг систем",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf8f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0c" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="mn" suppressHydrationWarning>
      <body
        className={`${outfit.variable} ${fraunces.variable} min-h-screen bg-background font-sans text-foreground antialiased`}
      >
        <Providers>
          <AuthProvider>
            <RouteGuard>
              <AppShell>{children}</AppShell>
            </RouteGuard>
            <Toaster />
          </AuthProvider>
        </Providers>
      </body>
    </html>
  );
}
