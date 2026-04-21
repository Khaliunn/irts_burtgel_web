"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ScanFace, Loader2, GraduationCap, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { getClasses, getStudentsByClass, type Student } from "@/lib/storage";
import type { UserRole } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const { login, register } = useAuth();

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regRole, setRegRole] = useState<UserRole>("teacher");
  const [regClassId, setRegClassId] = useState("");
  const [regStudentId, setRegStudentId] = useState("");
  const [regLoading, setRegLoading] = useState(false);

  const [classes, setClasses] = useState<any[]>([]);
  const [classStudents, setClassStudents] = useState<Student[]>([]);

  useEffect(() => {
    getClasses().then(setClasses);
  }, []);

  useEffect(() => {
    if (regClassId) {
      getStudentsByClass(regClassId).then(setClassStudents);
    } else {
      setClassStudents([]);
    }
  }, [regClassId]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword.trim()) return;
    setLoginLoading(true);
    const result = await login(loginEmail.trim(), loginPassword.trim());
    setLoginLoading(false);
    if (result.success) {
      toast.success("Амжилттай нэвтэрлээ");
      router.push("/");
    } else {
      toast.error(result.error || "Нэвтрэх боломжгүй");
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim() || !regEmail.trim() || !regPassword.trim()) return;
    if (regPassword.length < 6) {
      toast.error("Нууц үг хамгийн багадаа 6 тэмдэгт байна");
      return;
    }
    if (regRole === "student" && !regClassId) {
      toast.error("Сурагч эрхээр бүртгүүлэх бол ангиа сонгоно уу");
      return;
    }

    setRegLoading(true);
    const result = await register(
      regName.trim(),
      regEmail.trim(),
      regPassword.trim(),
      regRole,
      regRole === "student" ? regStudentId || undefined : undefined,
      regClassId || undefined
    );
    setRegLoading(false);
    if (result.success) {
      toast.success("Бүртгэл амжилттай. Нэвтэрлээ!");
      router.push("/");
    } else {
      toast.error(result.error || "Бүртгэл амжилтгүй");
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 opacity-80 dark:opacity-100 bg-[radial-gradient(ellipse_120%_80%_at_50%_-40%,hsl(var(--primary)_/_0.35),transparent),radial-gradient(ellipse_80%_50%_at_100%_0%,hsl(var(--accent)_/_0.15),transparent),radial-gradient(ellipse_60%_40%_at_0%_100%,hsl(280_60%_50%_/_0.12),transparent)]"
        aria-hidden
      />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent,hsl(var(--background))_65%)]" />

      <div className="absolute right-4 top-4 z-20 sm:right-6 sm:top-6 lg:right-10 lg:top-8">
        <ThemeToggle className="h-10 w-10 rounded-xl border border-border bg-background/80 shadow-sm backdrop-blur-sm dark:border-white/10 dark:bg-background/60" />
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-10 lg:flex-row lg:items-center lg:gap-16 lg:px-10">
        <div className="mb-10 flex flex-1 flex-col justify-center lg:mb-0 lg:pr-8">
          <div className="mb-8 inline-flex w-fit items-center gap-2 rounded-full border border-border bg-muted/50 px-4 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur dark:border-white/10 dark:bg-white/[0.04]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            AI нүүр таних · Ирцийн автомат бүртгэл
          </div>
          <h1 className="font-display text-4xl font-semibold leading-[1.1] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
            Сургуулийн ирцийг
            <span className="mt-1 block bg-gradient-to-r from-primary via-amber-600 to-accent bg-clip-text text-transparent dark:via-amber-300">
              ухаалгаар бүртгэх
            </span>
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-muted-foreground">
            Камераар зураг авахад л хангалттай — систем нь сурагчдыг таньж,
            ирцийг найдвартай хадгална.
          </p>
          {/* <div className="mt-10 hidden gap-6 border-t border-white/10 pt-10 sm:flex">
            <div>
              <p className="font-display text-3xl font-semibold text-primary">
                ArcFace
              </p>
              <p className="text-xs text-muted-foreground">embedding</p>
            </div>
            <div className="w-px bg-white/10" />
            <div>
              <p className="font-display text-3xl font-semibold text-accent">
                RL
              </p>
              <p className="text-xs text-muted-foreground">батлах порог</p>
            </div>
          </div> */}
        </div>

        <div className="flex flex-1 justify-center lg:justify-end">
          <Card className="w-full max-w-md shadow-xl dark:shadow-2xl dark:shadow-black/40">
            <Tabs defaultValue="login">
              <CardHeader className="space-y-6 pb-2 pt-8">
                <div className="flex justify-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-amber-600 text-primary-foreground shadow-lg shadow-primary/30">
                    <ScanFace className="h-7 w-7" />
                  </div>
                </div>
                <TabsList className="grid h-11 w-full grid-cols-2 rounded-xl bg-muted/80 p-1 dark:bg-white/[0.06]">
                  <TabsTrigger
                    value="login"
                    className="rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm dark:data-[state=active]:bg-white/10 dark:data-[state=active]:shadow-none"
                  >
                    Нэвтрэх
                  </TabsTrigger>
                  <TabsTrigger
                    value="register"
                    className="rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm dark:data-[state=active]:bg-white/10 dark:data-[state=active]:shadow-none"
                  >
                    Бүртгүүлэх
                  </TabsTrigger>
                </TabsList>
              </CardHeader>

              <CardContent className="pb-8 pt-2">
                <TabsContent value="login" className="mt-0 outline-none">
                  <form onSubmit={handleLogin} className="flex flex-col gap-4">
                    <div>
                      <Label htmlFor="login-email" className="text-foreground">
                        Имэйл хаяг
                      </Label>
                      <Input
                        id="login-email"
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="example@email.com"
                        className="mt-2"
                        autoComplete="email"
                      />
                    </div>
                    <div>
                      <Label
                        htmlFor="login-password"
                        className="text-foreground"
                      >
                        Нууц үг
                      </Label>
                      <Input
                        id="login-password"
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Нууц үг"
                        className="mt-2"
                        autoComplete="current-password"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={
                        loginLoading ||
                        !loginEmail.trim() ||
                        !loginPassword.trim()
                      }
                      className="mt-2 h-11 w-full"
                      size="lg"
                    >
                      {loginLoading && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      Нэвтрэх
                    </Button>
                  </form>
                </TabsContent>

                <TabsContent value="register" className="mt-0 outline-none">
                  <form
                    onSubmit={handleRegister}
                    className="flex flex-col gap-4"
                  >
                    <div>
                      <Label htmlFor="reg-name" className="text-foreground">
                        Нэр
                      </Label>
                      <Input
                        id="reg-name"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Таны нэр"
                        className="mt-2"
                      />
                    </div>
                    <div>
                      <Label htmlFor="reg-email" className="text-foreground">
                        Имэйл хаяг
                      </Label>
                      <Input
                        id="reg-email"
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="example@email.com"
                        className="mt-2"
                        autoComplete="email"
                      />
                    </div>
                    <div>
                      <Label htmlFor="reg-password" className="text-foreground">
                        Нууц үг
                      </Label>
                      <Input
                        id="reg-password"
                        type="password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="6+ тэмдэгт"
                        className="mt-2"
                        autoComplete="new-password"
                      />
                    </div>
                    <div>
                      <Label className="text-foreground">Эрх</Label>
                      <Select
                        value={regRole}
                        onValueChange={(v) => {
                          setRegRole(v as UserRole);
                          setRegClassId("");
                          setRegStudentId("");
                        }}
                      >
                        <SelectTrigger className="mt-2 h-11">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="teacher">
                            <div className="flex items-center gap-2">
                              <ShieldCheck className="h-4 w-4 text-primary" />
                              Багш
                            </div>
                          </SelectItem>
                          <SelectItem value="student">
                            <div className="flex items-center gap-2">
                              <GraduationCap className="h-4 w-4 text-accent" />
                              Сурагч
                            </div>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {regRole === "student" && (
                      <>
                        <div>
                          <Label className="text-foreground">
                            Анги
                          </Label>
                          <Select
                            value={regClassId}
                            onValueChange={(v) => {
                              setRegClassId(v);
                              setRegStudentId("");
                            }}
                          >
                            <SelectTrigger className="mt-2 h-11">
                              <SelectValue placeholder="Анги сонгох (заавал)" />
                            </SelectTrigger>
                            <SelectContent>
                              {classes.map((cls) => (
                                <SelectItem key={cls.id} value={cls.id}>
                                  {cls.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <p className="mt-1.5 text-xs text-muted-foreground">
                            Өөрийн харьяалах ангийг заавал сонгоно.
                          </p>
                        </div>
                        {regClassId && classStudents.length > 0 && (
                          <div>
                            <Label className="text-foreground">
                              Сурагчийн бүртгэлтэй холбох (заавал биш)
                            </Label>
                            <Select
                              value={regStudentId}
                              onValueChange={setRegStudentId}
                            >
                              <SelectTrigger className="mt-2 h-11">
                                <SelectValue placeholder="Өөрийгөө сонгох" />
                              </SelectTrigger>
                              <SelectContent>
                                {classStudents.map((s) => (
                                  <SelectItem key={s.id} value={s.id}>
                                    {s.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </>
                    )}

                    {regRole === "teacher" && (
                      <div>
                        <Label className="text-foreground">
                          Хариуцах анги (сонголт)
                        </Label>
                        <Select
                          value={regClassId}
                          onValueChange={(v) => {
                            setRegClassId(v);
                            setRegStudentId("");
                          }}
                        >
                          <SelectTrigger className="mt-2 h-11">
                            <SelectValue placeholder="Анги сонгох" />
                          </SelectTrigger>
                          <SelectContent>
                            {classes.map((cls) => (
                              <SelectItem key={cls.id} value={cls.id}>
                                {cls.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          Сонгосон тохиолдолд `Сурагчид` хэсэг дээр зөвхөн энэ
                          ангийн сурагчид харагдана.
                        </p>
                      </div>
                    )}

                    <Button
                      type="submit"
                      disabled={
                        regLoading ||
                        !regName.trim() ||
                        !regEmail.trim() ||
                        !regPassword.trim() ||
                        (regRole === "student" && !regClassId)
                      }
                      className="mt-2 h-11 w-full"
                      size="lg"
                    >
                      {regLoading && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      Бүртгүүлэх
                    </Button>
                  </form>
                </TabsContent>
              </CardContent>
            </Tabs>
          </Card>
        </div>
      </div>
    </div>
  );
}
