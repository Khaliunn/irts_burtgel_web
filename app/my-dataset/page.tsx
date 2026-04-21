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
  Camera,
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
  upsertStudentMinimal,
  ensureStudentInClass,
  type Student,
} from "@/lib/storage";
import { updateUserStudentLink } from "@/lib/auth";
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

        // 3. Олдохгүй, ангитай сурагч бол автоматаар бүртгэл үүсгэнэ
        if (!student && user.role === "student" && user.classId) {
          const newStudentId = user.studentId || user.id;
          await upsertStudentMinimal(newStudentId, user.name, user.classId);
          await ensureStudentInClass(user.classId, newStudentId);
          if (!user.studentId) {
            try {
              await updateUserStudentLink(user.id, newStudentId);
            } catch {
              // non-fatal
            }
          }
          student = await getStudentById(newStudentId);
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
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          Миний зураг
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Нүүрний зургаа өгсний дараа ирц автоматаар бүртгэгдэнэ.
        </p>
      </header>

      {/* Сурагч холбогдоогүй — анги сонгоогүй бол шилжүүлнэ */}
      {!linkedStudent && (
        <Card className="border-warning/30 bg-warning/5">
          <CardContent className="py-5">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-warning mt-0.5 shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">
                  {user.classId
                    ? "Бүртгэл үүсгэж байна…"
                    : "Эхлээд анги сонгоно уу"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {user.classId
                    ? "Түр хүлээгээд дахин ачаална уу."
                    : "Нүүрний зургаа бүртгэхийн тулд эхлээд өөрийн ангийг сонгох шаардлагатай."}
                </p>
                {!user.classId && (
                  <Button
                    asChild
                    size="sm"
                    className="mt-3 gap-1.5"
                  >
                    <a href="/select-class">Анги сонгох руу очих</a>
                  </Button>
                )}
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
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">
                  {linkedStudent.photoKeys?.length > 0
                    ? "Нэмэлт зураг оруулах"
                    : "Зургаа оруулцгаая"}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Дөрвөн өнцгөөс зураг авснаар таны нүүрийг илүү найдвартай
                  таньдаг болно. Нэг алхам бүр хэдхэн секунд.
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <ol className="space-y-2 text-sm">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                      1
                    </span>
                    <span>Камер руу шууд харж зогсоно.</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                      2
                    </span>
                    <span>
                      Толгойгоо зүүн, баруун, дээш тийш бага зэрэг эргүүлж
                      тус бүрд нэг зураг авна.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                      3
                    </span>
                    <span>
                      Бүрэн дуусмагц зургууд автоматаар системд нэмэгдэнэ.
                    </span>
                  </li>
                </ol>
                <Button
                  onClick={() => setPageState("capturing")}
                  size="lg"
                  className="w-full gap-2"
                >
                  <Camera className="h-4 w-4" />
                  {linkedStudent.photoKeys?.length > 0
                    ? "Нэмэлт зураг авах"
                    : "Эхлэх"}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Capturing */}
          {pageState === "capturing" && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">
                  Зургаа авна уу
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Камерын өмнө тав тухтай суугаад заасан чиглэлийн дагуу
                  толгойгоо эргүүлээрэй.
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
              <CardContent className="flex flex-col items-center gap-3 py-14">
                <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
                <div className="text-center">
                  <p className="font-medium">Зургуудыг бүртгэж байна</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Түр хүлээнэ үү, нүүр таних загварт нэмж байна.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Done */}
          {pageState === "done" && (
            <Card>
              <CardContent className="flex flex-col items-center gap-4 py-12">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/10">
                  <CheckCircle className="h-6 w-6 text-success" />
                </div>
                <div className="max-w-sm text-center">
                  <p className="font-medium">Баярлалаа!</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Зургууд амжилттай хадгалагдлаа. Одооноос хойш ирц
                    автоматаар таныг тэмдэглэж байх болно.
                  </p>
                </div>
                <div className="flex w-full max-w-xs flex-col gap-2 sm:flex-row">
                  <Button
                    onClick={handleRetake}
                    variant="outline"
                    className="flex-1 gap-2"
                  >
                    <ImagePlus className="h-4 w-4" />
                    Дахин нэмэх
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
