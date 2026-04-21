"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, CheckCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  addStudent,
  assignStudentToClass,
  ensureStudentInClass,
  getClassById,
  getClasses,
  getStudentById,
  type ClassInfo,
  upsertStudentMinimal,
} from "@/lib/storage";
import { updateUserClassId, updateUserStudentLink } from "@/lib/auth";

export default function SelectClassPage() {
  const router = useRouter();
  const { user, refreshSession } = useAuth();
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [verifyInfo, setVerifyInfo] = useState<{
    classId: string;
    studentId: string;
    studentIdsCount: number;
    included: boolean;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await getClasses();
        if (cancelled) return;
        setClasses(list);
      } catch (e) {
        console.error(e);
        toast.error("Ангиудыг уншихад алдаа гарлаа");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (user?.classId) setSelectedClassId(user.classId);
  }, [user?.classId]);

  // Self-heal: if user has studentId + classId but students/{studentId} is missing
  // (or class membership is inconsistent), fix it automatically.
  useEffect(() => {
    if (!user) return;
    if (user.role !== "student") return;
    if (!user.classId || !user.studentId) return;

    let cancelled = false;
    (async () => {
      try {
        const s = await getStudentById(user.studentId!);
        if (cancelled) return;
        if (!s) {
          await upsertStudentMinimal(user.studentId!, user.name, user.classId!);
        } else if (s.classId !== user.classId) {
          await assignStudentToClass(user.studentId!, user.classId!);
        }
        await ensureStudentInClass(user.classId!, user.studentId!);
      } catch (e) {
        console.warn("Self-heal student/class link failed:", e);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId),
    [classes, selectedClassId]
  );

  const handleSave = async () => {
    if (!user) return;
    if (user.role !== "student") {
      toast.error("Энэ хэсэг зөвхөн сурагчид зориулсан");
      return;
    }
    if (!selectedClassId) {
      toast.error("Анги сонгоно уу");
      return;
    }

    setSaving(true);
    try {
      await updateUserClassId(user.id, selectedClassId);

      // "Ангид бүртгэгдэх" (classes.studentIds) логик
      let effectiveStudentId = user.studentId;
      if (effectiveStudentId) {
        const existing = await getStudentById(effectiveStudentId);
        if (!existing) {
          // `studentId` нь бодитоор students дээр байхгүй (ихэвчлэн UID буруу хадгалсан кейс)
          await upsertStudentMinimal(effectiveStudentId, user.name, selectedClassId);
        }
        await assignStudentToClass(effectiveStudentId, selectedClassId);
      } else {
        const created = await addStudent(
          user.name,
          selectedClassId,
          [],
          []
        );
        await updateUserStudentLink(user.id, created.id);
        effectiveStudentId = created.id;
      }

      // Force/verify: ensure class doc reflects membership (idempotent)
      if (effectiveStudentId) {
        await ensureStudentInClass(selectedClassId, effectiveStudentId);
        const cls = await getClassById(selectedClassId);
        if (cls) {
          const included = cls.studentIds.includes(effectiveStudentId);
          setVerifyInfo({
            classId: selectedClassId,
            studentId: effectiveStudentId,
            studentIdsCount: cls.studentIds.length,
            included,
          });
          if (!included) {
            toast.error(
              "DB дээр classes.studentIds талбар шинэчлэгдэхгүй байна. Firestore Console дээр зөв project/database-г харж байгаа эсэхээ шалгана уу."
            );
            return;
          }
        }
      }

      await refreshSession();
      toast.success(`"${selectedClass?.name ?? "Анги"}" сонгогдлоо`);
      router.push("/my-attendance");
    } catch (e) {
      console.error(e);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const code = (e as any)?.code as string | undefined;
      toast.error(
        code
          ? `Анги хадгалахад алдаа гарлаа (${code})`
          : "Анги хадгалахад алдаа гарлаа"
      );
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Анги сонгох
        </h1>
        <p className="text-sm text-muted-foreground">
          Өөрийн харьяалах ангийг сонгоод хадгална уу.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-foreground">
            <BookOpen className="h-5 w-5 text-primary" />
            Анги
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Уншиж байна...
            </div>
          ) : classes.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Одоогоор анги бүртгэгдээгүй байна. Багшаас анги үүсгүүлэх шаардлагатай.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <Label className="text-foreground">Анги сонгох</Label>
              <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Анги сонгоно уу" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((cls) => (
                    <SelectItem key={cls.id} value={cls.id}>
                      {cls.name} ({cls.studentIds.length})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button
                  onClick={() => void handleSave()}
                  disabled={saving || loading || !selectedClassId}
                  className="gap-2"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle className="h-4 w-4" />
                  )}
                  Хадгалах
                </Button>
                {user.classId && (
                  <p className="text-xs text-muted-foreground">
                    Одоогийн сонголт: {selectedClass?.name ?? "—"}
                  </p>
                )}
              </div>
              {verifyInfo && (
                <div className="mt-3 rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                  <p>
                    classId: <span className="font-mono">{verifyInfo.classId}</span>
                  </p>
                  <p>
                    studentId:{" "}
                    <span className="font-mono">{verifyInfo.studentId}</span>
                  </p>
                  <p>classes.studentIds length: {verifyInfo.studentIdsCount}</p>
                  <p>included: {String(verifyInfo.included)}</p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

