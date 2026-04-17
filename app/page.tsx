"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Users,
  CalendarCheck,
  History,
  TrendingUp,
  BookOpen,
  ArrowUpRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  getClasses,
  getStudents,
  getAttendanceRecords,
  type AttendanceRecord,
  type ClassInfo,
} from "@/lib/storage";

export default function DashboardPage() {
  const [stats, setStats] = useState({
    totalStudents: 0,
    totalClasses: 0,
    todayAttendance: 0,
    todayTotal: 0,
    totalRecords: 0,
  });
  const [recentRecords, setRecentRecords] = useState<
    (AttendanceRecord & { className: string })[]
  >([]);
  const [classes, setClasses] = useState<ClassInfo[]>([]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const [allClasses, allStudents, allRecords] = await Promise.all([
          getClasses(),
          getStudents(),
          getAttendanceRecords(),
        ]);

        const today = new Date().toISOString().split("T")[0];

        const todayRecords = allRecords.filter((r) => r.date === today);
        const todayPresent = new Set<string>();
        const todayClassStudents = new Set<string>();
        for (const r of todayRecords) {
          for (const sid of r.presentStudentIds) todayPresent.add(sid);
          const cls = allClasses.find((c) => c.id === r.classId);
          if (cls) {
            for (const sid of cls.studentIds) todayClassStudents.add(sid);
          }
        }

        setStats({
          totalStudents: allStudents.length,
          totalClasses: allClasses.length,
          todayAttendance: todayPresent.size,
          todayTotal: todayClassStudents.size || allStudents.length,
          totalRecords: allRecords.length,
        });

        const recent = allRecords
          .sort(
            (a, b) =>
              new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          )
          .slice(0, 5)
          .map((r) => ({
            ...r,
            className:
              allClasses.find((c) => c.id === r.classId)?.name || "Тодорхойгүй",
          }));

        setRecentRecords(recent);
        setClasses(allClasses);
      } catch (error) {
        console.error("Error loading dashboard data:", error);
      }
    };

    loadData();
  }, []);

  const attendanceRate =
    stats.todayTotal > 0
      ? Math.round((stats.todayAttendance / stats.todayTotal) * 100)
      : 0;

  const statCards = [
    {
      label: "Нийт сурагч",
      value: stats.totalStudents,
      hint: `${stats.totalClasses} ангид`,
      icon: Users,
      accent: "from-primary/25 to-amber-600/10 text-primary",
    },
    {
      label: "Өнөөдрийн ирц",
      value: stats.todayAttendance,
      sub: stats.todayTotal,
      hint: `${attendanceRate}% ирсэн`,
      icon: CalendarCheck,
      accent:
        "from-accent/25 to-emerald-600/15 text-accent dark:to-emerald-900/20",
    },
    {
      label: "Нийт ангиуд",
      value: stats.totalClasses,
      hint: "Идэвхтэй ангиуд",
      icon: BookOpen,
      accent:
        "from-violet-500/20 to-fuchsia-600/10 text-violet-700 dark:text-violet-300",
    },
    {
      label: "Нийт бүртгэл",
      value: stats.totalRecords,
      hint: "Ирцийн түүх",
      icon: TrendingUp,
      accent:
        "from-sky-500/20 to-blue-600/10 text-sky-700 dark:text-sky-300",
    },
  ];

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between animate-slide-up">
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-primary/80">
            Тавтай морилно уу
          </p>
          <h1 className="font-display text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
            Хянах самбар
          </h1>
          <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
            Ирц, сурагч, ангийн товч мэдээллийг нэг дороос харна уу.
          </p>
        </div>
        <Button asChild size="lg" className="shrink-0 gap-2">
          <Link href="/attendance">
            <Camera className="h-4 w-4" />
            Ирц бүртгэх
          </Link>
        </Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 animate-slide-up" style={{ animationDelay: "100ms", animationFillMode: "both" }}>
        {statCards.map((s) => (
          <Card
            key={s.label}
            className="group relative overflow-hidden bg-gradient-to-b from-card/80 to-card/40 backdrop-blur-xl border-border/50 transition-all duration-500 hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/5 dark:border-white/5 dark:hover:border-white/10"
          >
            <div
              className={`pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-gradient-to-br ${s.accent} opacity-[0.15] blur-2xl group-hover:opacity-30 transition-opacity duration-500`}
            />
            <CardHeader className="relative flex flex-row items-start justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {s.label}
              </CardTitle>
              <div
                className={`rounded-xl bg-gradient-to-br p-2.5 ${s.accent} bg-opacity-100`}
              >
                <s.icon className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent className="relative">
              <p className="font-display text-3xl font-semibold tabular-nums text-foreground">
                {s.value}
                {s.sub !== undefined && (
                  <span className="text-lg font-normal text-muted-foreground">
                    {" "}
                    / {s.sub}
                  </span>
                )}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{s.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5 animate-slide-up" style={{ animationDelay: "200ms", animationFillMode: "both" }}>
        <Card className="lg:col-span-2 bg-gradient-to-b from-card/90 to-card/50 backdrop-blur-xl border-border/50 dark:border-white/5">
          <CardHeader>
            <CardTitle className="font-display text-xl font-semibold">
              Хурдан үйлдлүүд
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {[
              {
                href: "/attendance",
                icon: Camera,
                title: "Ирц бүртгэх",
                desc: "Камераар зураг авч таних",
              },
              {
                href: "/students",
                icon: Users,
                title: "Сурагчид",
                desc: "Бүртгэл, нүүрний зураг",
              },
              {
                href: "/history",
                icon: History,
                title: "Ирцийн түүх",
                desc: "Огноогоор шүүж харах",
              },
            ].map((item) => (
              <Button
                key={item.href}
                asChild
                variant="outline"
                className="h-auto justify-between gap-3 rounded-xl py-4 pr-3 text-left hover:bg-muted/60 dark:hover:bg-white/[0.06]"
              >
                <Link href={item.href}>
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                      <item.icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="font-medium text-foreground">{item.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground opacity-60" />
                </Link>
              </Button>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3 bg-gradient-to-b from-card/90 to-card/50 backdrop-blur-xl border-border/50 dark:border-white/5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="font-display text-xl font-semibold">
              Сүүлийн бүртгэлүүд
            </CardTitle>
            {recentRecords.length > 0 && (
              <Button variant="ghost" size="sm" asChild className="gap-1">
                <Link href="/history">
                  Бүгд
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {recentRecords.length === 0 ? (
              <div className="flex flex-col items-center gap-4 py-14 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/70 dark:bg-white/[0.05]">
                  <CalendarCheck className="h-7 w-7 text-muted-foreground/50" />
                </div>
                <p className="text-sm text-muted-foreground">
                  Ирцийн бүртгэл одоогоор байхгүй байна
                </p>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/attendance">Эхний ирц бүртгэх</Link>
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {recentRecords.map((record) => (
                  <div
                    key={record.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-4 py-3 transition-colors hover:bg-muted/50 dark:border-white/[0.06] dark:bg-white/[0.02] dark:hover:bg-white/[0.04]"
                  >
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {record.className}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(record.timestamp).toLocaleString("mn-MN")}
                      </p>
                    </div>
                    <Badge className="border-0 bg-primary/15 font-medium text-primary">
                      {record.presentStudentIds.length} ирсэн
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {classes.length > 0 && (
        <Card className="bg-gradient-to-b from-card/90 to-card/50 backdrop-blur-xl border-border/50 dark:border-white/5 animate-slide-up" style={{ animationDelay: "300ms", animationFillMode: "both" }}>
          <CardHeader>
            <CardTitle className="font-display text-xl font-semibold">
              Ангиуд
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {classes.map((cls) => (
                <div
                  key={cls.id}
                  className="flex items-center justify-between rounded-xl border border-border/50 bg-muted/20 px-4 py-3.5 transition-colors hover:bg-muted/40 dark:border-white/[0.04] dark:bg-white/[0.01] dark:hover:bg-white/[0.03]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {cls.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {cls.studentIds.length} сурагч
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
