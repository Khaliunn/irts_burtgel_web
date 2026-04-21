"use client";

import { useState, useEffect, useCallback } from "react";
import { Camera, CheckCircle, BookOpen, Save } from "lucide-react";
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
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { TeacherAttendanceRecognizer } from "@/components/teacher-attendance-recognizer";
import {
  getClasses,
  getStudentsByClass,
  addAttendanceRecord,
  type ClassInfo,
  type Student,
  type UnrecognizedFace,
} from "@/lib/storage";
import { savePhoto } from "@/lib/db";
import type { RecognitionResult } from "@/lib/face-recognition";

export default function AttendancePage() {
  const { user } = useAuth();
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [classStudents, setClassStudents] = useState<Student[]>([]);
  const [results, setResults] = useState<RecognitionResult[] | null>(null);
  const [unrecognizedFaces, setUnrecognizedFaces] = useState<
    UnrecognizedFace[]
  >([]);
  const [linkedUnknownStudentIds, setLinkedUnknownStudentIds] = useState<
    string[]
  >([]);
  const [saved, setSaved] = useState(false);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [captureSession, setCaptureSession] = useState(0);

  useEffect(() => {
    getClasses().then(setClasses);
  }, []);

  // Lock class selection to teacher's assigned class (if any)
  useEffect(() => {
    if (!user) return;
    if (user.role === "teacher" && user.classId) {
      setSelectedClassId(user.classId);
    }
  }, [user]);

  useEffect(() => {
    if (selectedClassId) {
      getStudentsByClass(selectedClassId).then(setClassStudents);
    } else {
      setClassStudents([]);
    }
  }, [selectedClassId]);

  const handleSessionUpdate = useCallback(
    (
      payload: {
        results: RecognitionResult[];
        blob: Blob;
        unrecognizedFaces: UnrecognizedFace[];
      } | null
    ) => {
      if (!payload) {
        setResults(null);
        setCapturedBlob(null);
        setUnrecognizedFaces([]);
        setLinkedUnknownStudentIds([]);
        setSaved(false);
        return;
      }
      setResults(payload.results);
      setCapturedBlob(payload.blob);
      setUnrecognizedFaces(payload.unrecognizedFaces);
    },
    []
  );

  const handleSaveAttendance = async () => {
    if (!results || !selectedClassId) return;

    const presentIds = results
      .filter((r) => r.student !== null)
      .map((r) => r.student!.id);

    const uniquePresentIds = [
      ...new Set([...presentIds, ...linkedUnknownStudentIds]),
    ];

    if (
      unrecognizedFaces.length > 0 &&
      linkedUnknownStudentIds.length === 0
    ) {
      toast.message(
        "Танигдаагүй нүүрүүд байна. Тэднийг сурагчтай холбоогүй бол ирсэнд орохгүй."
      );
    }

    let photoKey = "";
    if (capturedBlob) {
      photoKey = `attendance-${crypto.randomUUID()}`;
      await savePhoto(photoKey, capturedBlob);
    }

    const today = new Date();
    await addAttendanceRecord({
      classId: selectedClassId,
      date: today.toISOString().split("T")[0],
      timestamp: today.toISOString(),
      presentStudentIds: uniquePresentIds,
      photoKey,
      unrecognizedFaces,
    });

    const students = await getStudentsByClass(selectedClassId);
    setSaved(true);
    toast.success(
      `Ирц хадгаллаа: ${uniquePresentIds.length}/${students.length} сурагч ирсэн`
    );
  };

  const handleReset = () => {
    setResults(null);
    setUnrecognizedFaces([]);
    setLinkedUnknownStudentIds([]);
    setSaved(false);
    setCapturedBlob(null);
    setCaptureSession((n) => n + 1);
  };

  const selectedClass = classes.find((c) => c.id === selectedClassId);
  const isTeacherLocked = user?.role === "teacher" && !!user.classId;

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          Ирц бүртгэх
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Бүлгийн зургийг оруулж, системд танигдаагүй сурагчдыг холбоод «Ирц хадгалах» дарна.
        </p>
      </header>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <BookOpen className="h-4 w-4 text-muted-foreground" />
            Анги сонгох
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Label className="text-sm text-muted-foreground">Ангийн нэр</Label>
              <Select
                value={selectedClassId}
                onValueChange={(v) => {
                  if (isTeacherLocked) return;
                  setSelectedClassId(v);
                  handleReset();
                }}
                disabled={isTeacherLocked}
              >
                <SelectTrigger className="mt-1.5">
                  <SelectValue placeholder="Анги сонгоно уу" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((cls) => (
                    <SelectItem key={cls.id} value={cls.id}>
                      {cls.name} ({cls.studentIds.length} сурагч)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {isTeacherLocked && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Та зөвхөн өөрийн ангийн ирцийг бүртгэх эрхтэй.
                </p>
              )}
            </div>
            {selectedClass && (
              <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                {classStudents.length} бүртгэлтэй сурагч
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {selectedClassId && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <Camera className="h-4 w-4 text-muted-foreground" />
              Бүлгийн зураг — таних
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Файлаас эсвэл камераар оруулна. Таньсны дараа танигдаагүй
              нүүрний хайрцаг дээр дарж сурагчтай холбоно уу.
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <TeacherAttendanceRecognizer
              key={captureSession}
              classId={selectedClassId}
              students={classStudents}
              onSessionUpdate={handleSessionUpdate}
              onRecognizeStart={() => setSaved(false)}
              onFaceRegistered={async (studentId) => {
                setLinkedUnknownStudentIds((prev) =>
                  prev.includes(studentId) ? prev : [...prev, studentId]
                );
                const list = await getStudentsByClass(selectedClassId);
                setClassStudents(list);
              }}
            />

            {results && capturedBlob && (
              <div className="flex flex-wrap gap-3 border-t pt-4">
                {!saved ? (
                  <Button onClick={handleSaveAttendance} className="gap-2">
                    <Save className="h-4 w-4" />
                    Ирц хадгалах
                  </Button>
                ) : (
                  <div className="flex items-center gap-2 rounded-md border border-success/30 bg-success/10 px-4 py-2 text-sm text-success">
                    <CheckCircle className="h-4 w-4" />
                    Ирц амжилттай хадгалагдлаа
                  </div>
                )}
                <Button variant="outline" onClick={handleReset}>
                  Шинэ зураг
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!selectedClassId && classes.length > 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12">
            <Camera className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">
              Ирц бүртгэхийн тулд эхлээд анги сонгоно уу.
            </p>
          </CardContent>
        </Card>
      )}

      {classes.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12">
            <BookOpen className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">
              Эхлээд анги болон сурагчдыг бүртгэнэ үү.
            </p>
            <Button variant="outline" size="sm" asChild>
              <a href="/students">Сурагчид руу очих</a>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
