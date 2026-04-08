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
            className="pointer-events-none fixed inset-0 opacity-50 dark:opacity-100 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,hsl(var(--glow-1)_/_0.22),transparent),radial-gradient(ellipse_60%_40%_at_100%_50%,hsl(var(--glow-2)_/_0.12),transparent),radial-gradient(ellipse_50%_30%_at_0%_80%,hsl(var(--glow-3)_/_0.1),transparent)] lg:left-[280px]"
            aria-hidden
          />
          <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
            {children}
          </div>
        </div>
      </main>
    </>
  );
}
