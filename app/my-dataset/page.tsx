"use client";

import { useEffect, useState, useCallback } from "react";
import {
  ScanFace,
  CheckCircle,
  ImagePlus,
  Loader2,
  GraduationCap,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { StudentCameraCapture } from "@/components/student-camera-capture";
import {
  getStudentById,
  getStudents,
  addPhotoKeyToStudent,
  type Student,
} from "@/lib/storage";
import { savePhoto, getPhotoURL } from "@/lib/db";
import {
  checkFaceCoreHealth,
  registerFaceForStudent,
} from "@/lib/face-recognition";

type PageState = "idle" | "capturing" | "processing" | "done";

export default function MyDatasetPage() {
  const { user } = useAuth();
  const [linkedStudent, setLinkedStudent] = useState<Student | null>(null);
  const [loadingStudent, setLoadingStudent] = useState(true);
  const [pageState, setPageState] = useState<PageState>("idle");
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [coreOnline, setCoreOnline] = useState<boolean | null>(null);

  // Сурагчийн мэдээллийг ачаална
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    (async () => {
      setLoadingStudent(true);
      try {
        let student: Student | null | undefined = null;

        // 1. user.studentId-аар хайна
        if (user.studentId) {
          student = await getStudentById(user.studentId);
        }

        // 2. Олдоогүй бол нэрээр хайна
        if (!student) {
          const all = await getStudents();
          student =
            all.find(
              (s) => s.name.toLowerCase() === user.name.toLowerCase()
            ) ?? null;
        }

        if (cancelled) return;
        setLinkedStudent(student ?? null);

        // Profile зураг ачаална
        if (student && student.photoKeys.length > 0) {
          const url = await getPhotoURL(student.photoKeys[0]);
          if (!cancelled) setProfilePhotoUrl(url);
        }

        // Face core шалгана
        const ok = await checkFaceCoreHealth();
        if (!cancelled) setCoreOnline(ok);
      } catch (e) {
        console.error(e);
      } finally {
        if (!cancelled) setLoadingStudent(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleCaptureComplete = useCallback(
    async (blobs: Blob[]) => {
      if (!linkedStudent) return;
      setPageState("processing");

      try {
        if (!coreOnline) {
          toast.error(
            "Нүүр таних сервер ажиллахгүй байна. face_recognition_core асаана уу."
          );
          setPageState("idle");
          return;
        }

        // Зургуудыг хадгалж, face recognition-д бүртгэнэ
        for (const blob of blobs) {
          const photoKey = `student-self-${crypto.randomUUID()}`;
          const photoUrl = await savePhoto(photoKey, blob);
          await addPhotoKeyToStudent(linkedStudent.id, photoUrl);
          await registerFaceForStudent(blob, linkedStudent.id);
        }

        // Profile зургийг шинэчилнэ
        const updatedStudent = await getStudentById(linkedStudent.id);
        if (updatedStudent && updatedStudent.photoKeys.length > 0) {
          const url = await getPhotoURL(updatedStudent.photoKeys[0]);
          setProfilePhotoUrl(url);
          setLinkedStudent(updatedStudent);
        }

        setPageState("done");
        toast.success(
          `${blobs.length} өнцгийн зураг амжилттай бүртгэгдлээ! Таних нарийвчлал сайжирна.`
        );
      } catch (e) {
        console.error(e);
        toast.error("Зураг хадгалахад алдаа гарлаа. Дахин оролдоно уу.");
        setPageState("idle");
      }
    },
    [linkedStudent, coreOnline]
  );

  const handleRetake = () => {
    setPageState("capturing");
  };

  if (!user) return null;

  // Ачаалж байна
  if (loadingStudent) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">
          Мэдээлэл ачаалж байна...
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-2xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Нүүр царай бүртгэх
        </h1>
        <p className="text-sm text-muted-foreground">
          Ирц автоматаар бүртгэгдэхийн тулд нүүрний зургаа бүртгүүлнэ үү
        </p>
      </div>

      {/* Сурагч холбогдоогүй */}
      {!linkedStudent && (
        <Card className="border-warning/30 bg-warning/5">
          <CardContent className="py-5">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-warning mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-foreground">
                  Таны бүртгэл сурагчийн жагсаалтаас олдсонгүй
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Эхлээд багш таныг системд бүртгэсэн байх ёстой. Багштайгаа
                  холбогдоно уу.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Face core offline */}
      {linkedStudent && coreOnline === false && (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="py-5">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-destructive mt-0.5 shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">
                  Нүүр таних сервер ажиллахгүй байна
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  face_recognition_core API асаагаагүй байна. Багшид мэдэгдэнэ
                  үү.
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  const ok = await checkFaceCoreHealth();
                  setCoreOnline(ok);
                  if (ok) toast.success("Сервер холбогдлоо!");
                  else toast.error("Сервер хүрэхгүй байна.");
                }}
                className="gap-1.5 shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Дахин шалгах
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Сурагчийн мэдээлэл + одоогийн зургийн тоо */}
      {linkedStudent && (
        <Card>
          <CardContent className="flex items-center gap-4 py-4">
            {/* Profile зураг */}
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
              {profilePhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profilePhotoUrl}
                  alt={linkedStudent.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <GraduationCap className="h-7 w-7 text-muted-foreground" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-foreground truncate">
                {linkedStudent.name}
              </p>
              <p className="text-xs text-muted-foreground">
                Бүртгэлтэй сурагч
              </p>
            </div>
            <Badge
              variant="secondary"
              className="shrink-0 gap-1 bg-primary/10 text-primary"
            >
              <ScanFace className="h-3.5 w-3.5" />
              {linkedStudent.photoKeys?.length ?? 0} зураг
            </Badge>
          </CardContent>
        </Card>
      )}

      {/* Үндсэн агуулга */}
      {linkedStudent && coreOnline !== false && (
        <>
          {/* Idle — эхлэх */}
          {pageState === "idle" && (
            <Card className="border-primary/20 bg-primary/[0.03]">
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <ScanFace className="h-5 w-5 text-primary" />
                  Нүүр царай бүртгэх
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  4 өнцгөөс зураг авснаар систем таныг илүү нарийн таних
                  болно. Камерын өмнө тав тухтай суугаад эхлэх товч дарна уу.
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {/* Алхамуудын тайлбар */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    { icon: "👤", label: "Урд талаас" },
                    { icon: "👈", label: "Зүүн тийш" },
                    { icon: "👉", label: "Баруун тийш" },
                    { icon: "👆", label: "Дээш харах" },
                  ].map((step) => (
                    <div
                      key={step.label}
                      className="flex flex-col items-center gap-1.5 rounded-lg border bg-background p-3"
                    >
                      <span className="text-2xl">{step.icon}</span>
                      <span className="text-xs font-medium text-muted-foreground text-center">
                        {step.label}
                      </span>
                    </div>
                  ))}
                </div>
                <Button
                  onClick={() => setPageState("capturing")}
                  size="lg"
                  className="gap-2 w-full"
                >
                  <ScanFace className="h-5 w-5" />
                  {linkedStudent.photoKeys?.length > 0
                    ? "Нэмэлт зураг авах"
                    : "Бүртгэл эхлэх"}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Capturing */}
          {pageState === "capturing" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-foreground">
                  Нүүрний зураг авах
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Камер руу харж, доорх товчийг дарна уу. 4 алхам байна.
                </p>
              </CardHeader>
              <CardContent>
                <StudentCameraCapture
                  onComplete={handleCaptureComplete}
                  onCancel={() => setPageState("idle")}
                />
              </CardContent>
            </Card>
          )}

          {/* Processing */}
          {pageState === "processing" && (
            <Card>
              <CardContent className="flex flex-col items-center gap-4 py-16">
                <div className="relative">
                  <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  </div>
                </div>
                <div className="text-center">
                  <p className="font-semibold text-foreground">
                    Зургийг бүртгэж байна...
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Нүүр таних загварт нэмж байна. Түр хүлээнэ үү.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Done */}
          {pageState === "done" && (
            <Card className="border-success/30 bg-success/5">
              <CardContent className="flex flex-col items-center gap-5 py-12">
                <div className="h-16 w-16 rounded-full bg-success/15 flex items-center justify-center">
                  <CheckCircle className="h-9 w-9 text-success" />
                </div>
                <div className="text-center">
                  <p className="text-lg font-bold text-foreground">
                    Амжилттай бүртгэгдлээ!
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground max-w-xs">
                    Таны нүүрний зураг системд бүртгэгдлээ. Цаашид ирцийн
                    бүртгэлд автоматаар таньж тэмдэглэнэ.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 w-full max-w-xs">
                  <Button
                    onClick={handleRetake}
                    variant="outline"
                    className="gap-2 flex-1"
                  >
                    <ImagePlus className="h-4 w-4" />
                    Нэмэлт зураг авах
                  </Button>
                  <Button
                    onClick={() => setPageState("idle")}
                    variant="ghost"
                    className="flex-1"
                  >
                    Буцах
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
