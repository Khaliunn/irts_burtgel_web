"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Camera,
  Users,
  LayoutDashboard,
  History,
  ScanFace,
  Menu,
  X,
  LogOut,
  GraduationCap,
  CalendarCheck,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/components/auth-provider";
import { ThemeToggle } from "@/components/theme-toggle";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const teacherNavItems: NavItem[] = [
  { href: "/", label: "Хянах самбар", icon: LayoutDashboard },
  { href: "/students", label: "Сурагчид", icon: Users },
  { href: "/attendance", label: "Ирц бүртгэх", icon: Camera },
  { href: "/history", label: "Ирцийн түүх", icon: History },
];

const studentNavItems: NavItem[] = [
  { href: "/select-class", label: "Анги сонгох", icon: Users },
  { href: "/my-attendance", label: "Миний ирц", icon: CalendarCheck },
  { href: "/my-dataset", label: "Нүүр бүртгэх", icon: ScanFace },
];

function NavLinks({
  items,
  pathname,
  onNavigate,
  className,
}: {
  items: NavItem[];
  pathname: string;
  onNavigate?: () => void;
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-col gap-1", className)}>
      {items.map((item) => {
        const active = pathname === item.href;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-300",
                active
                  ? "bg-foreground/5 text-foreground dark:bg-white/10"
                  : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground dark:hover:bg-white/5"
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-all duration-300",
                  active
                    ? "bg-primary text-primary-foreground shadow-md shadow-primary/20 scale-100"
                    : "text-muted-foreground group-hover:scale-110"
                )}
              >
                <item.icon className="h-4 w-4" />
              </span>
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AppNavigation() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();

  if (!user) return null;

  const navItems =
    user.role === "teacher" ? teacherNavItems : studentNavItems;

  const closeMobile = () => setMobileOpen(false);

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className="fixed inset-y-0 left-0 z-50 hidden w-[280px] flex-col border-r border-sidebar-border bg-sidebar/95 backdrop-blur-xl lg:flex"
        aria-label="Үндсэн цэс"
      >
        <div className="flex h-full flex-col px-4 pb-6 pt-8">
          <Link
            href={user.role === "teacher" ? "/" : "/my-attendance"}
            className="mb-10 flex items-center gap-3 px-2"
          >
            <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-primary via-amber-400 to-amber-600 text-primary-foreground shadow-lg shadow-primary/20">
              <ScanFace className="h-5 w-5" />
              <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[9px] font-bold text-accent-foreground">
                AI
              </span>
            </div>
            <div className="min-w-0">
              <p className="font-display text-lg font-semibold leading-tight tracking-tight text-foreground">
                Ирц бүртгэл
              </p>
              <p className="text-xs text-muted-foreground">Нүүр таних систем</p>
            </div>
          </Link>

          <nav className="flex-1 overflow-y-auto">
            <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/80">
              Цэс
            </p>
            <NavLinks items={navItems} pathname={pathname} />
          </nav>

          <div className="mt-6 space-y-3 border-t border-sidebar-border pt-6">
            <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-b from-muted/50 to-muted/20 p-3 ring-1 ring-border/50 dark:from-white/[0.04] dark:to-transparent dark:ring-white/[0.05] shadow-xs">
              <div
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br shadow-inner",
                  user.role === "teacher"
                    ? "from-primary to-amber-600 text-primary-foreground"
                    : "from-accent to-blue-600 text-accent-foreground"
                )}
              >
                {user.role === "teacher" ? (
                  <ShieldCheck className="h-5 w-5" />
                ) : (
                  <GraduationCap className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {user.name}
                </p>
                <Badge
                  variant="secondary"
                  className={cn(
                    "mt-0.5 border-0 px-2 py-0 text-[10px] font-semibold uppercase tracking-wider bg-transparent shadow-none",
                    user.role === "teacher"
                      ? "text-primary dark:text-primary/90"
                      : "text-accent dark:text-accent/90"
                  )}
                >
                  {user.role === "teacher" ? "Багш" : "Сурагч"}
                </Badge>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={logout}
                className="h-9 w-9 shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground dark:hover:bg-white/10"
                aria-label="Гарах"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary/80" />
                <span className="truncate">Гэрэл / харанхуй</span>
              </div>
              <ThemeToggle className="h-9 w-9 shrink-0" />
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="fixed left-0 right-0 top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur-xl lg:hidden">
        <Link
          href={user.role === "teacher" ? "/" : "/my-attendance"}
          className="flex items-center gap-2"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-amber-600 text-primary-foreground">
            <ScanFace className="h-4 w-4" />
          </div>
          <span className="font-display text-base font-semibold text-foreground">
            Ирц бүртгэл
          </span>
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle className="h-9 w-9" />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="h-9 w-9 text-foreground"
            aria-label={mobileOpen ? "Цэс хаах" : "Цэс нээх"}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm dark:bg-black/60 lg:hidden"
            aria-label="Цэс хаах"
            onClick={closeMobile}
          />
          <div className="fixed inset-y-0 right-0 z-50 w-[min(100%,320px)] border-l border-border bg-background p-4 pt-16 shadow-xl backdrop-blur-xl dark:border-white/[0.08] dark:bg-zinc-950/98 dark:shadow-2xl lg:hidden">
            <div className="mb-6 flex items-center gap-3 rounded-xl bg-muted/50 p-3 dark:bg-white/[0.04]">
              <div
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-xl",
                  user.role === "teacher"
                    ? "bg-primary/20 text-primary"
                    : "bg-accent/20 text-accent"
                )}
              >
                {user.role === "teacher" ? (
                  <ShieldCheck className="h-5 w-5" />
                ) : (
                  <GraduationCap className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <Badge
                  variant="secondary"
                  className="mt-1 border-0 text-[10px]"
                >
                  {user.role === "teacher" ? "Багш" : "Сурагч"}
                </Badge>
              </div>
            </div>
            <NavLinks
              items={navItems}
              pathname={pathname}
              onNavigate={closeMobile}
            />
            <div className="mt-6 flex items-center justify-between rounded-xl border border-border px-3 py-2 dark:border-white/10">
              <span className="text-xs text-muted-foreground">Горим</span>
              <ThemeToggle className="h-9 w-9" />
            </div>
            <Button
              variant="outline"
              className="mt-4 w-full justify-start gap-2"
              onClick={() => {
                closeMobile();
                logout();
              }}
            >
              <LogOut className="h-4 w-4" />
              Гарах
            </Button>
          </div>
        </>
      )}
    </>
  );
}
