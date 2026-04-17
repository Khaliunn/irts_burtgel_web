"use client";

import { useAuth } from "@/components/auth-provider";
import { AppNavigation } from "@/components/app-navigation";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  if (!user) {
    return <div className="min-h-screen">{children}</div>;
  }

  return (
    <>
      <AppNavigation />
      <main className="min-h-screen pt-14 lg:pt-0 lg:pl-[280px]">
        <div className="relative min-h-full">
          <div
            className="pointer-events-none fixed inset-0 opacity-40 dark:opacity-60 transition-opacity duration-1000 bg-[radial-gradient(circle_at_50%_0%,hsl(var(--primary)_/_0.1),transparent_50%),radial-gradient(circle_at_100%_20%,hsl(var(--accent)_/_0.08),transparent_40%),radial-gradient(circle_at_0%_100%,hsl(var(--glow-3)_/_0.05),transparent_40%)] lg:left-[280px] animate-fade-in"
            aria-hidden
          />
          <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10 animate-fade-in">
            {children}
          </div>
        </div>
      </main>
    </>
  );
}
