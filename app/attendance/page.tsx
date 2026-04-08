"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Camera,
  CheckCircle,
  BookOpen,
  Save,
  Users,
  UserCircle2,
} from "lucide-react";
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
        "Анхаар: танигдаагүй нүүрүүд байна. Тэдгээрийг сурагчтай холбоогүй бол ирсэнд орохгүй. Холбосон сурагчдыг «Ирц хадгалах»-д автоматаар нэмнэ."
      );
    }

    let photoKey = "";
    if (capturedBlob) {
      photoKey = `attendance-${crypto.randomUUID()}`;
      await savePhoto(photoKey, capturedBlob);
    }

    const today = new Date();
    addAttendanceRecord({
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

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Ирц бүртгэх
        </h1>
        <p className="text-sm text-muted-foreground">
          Багш эсвэл оюутан хоёр замаар ирц өгч болно — доорх сонголтуудыг уншина уу.
        </p>
      </div>

      <Card className="border-border/80">
        <CardHeader>
          <CardTitle className="text-base text-foreground">
            Ирц өгөх хоёр боломж
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="flex gap-3 rounded-xl border border-border bg-muted/30 p-4 dark:bg-white/[0.03]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="font-medium text-foreground">1. Багш (энэ хуудас)</p>
              <p className="mt-1 text-sm text-muted-foreground">
                «Царай таних» (recognizer) шиг: файл эсвэл камераар зураг оруулж
                танина. Танигдаагүй хайрцаг дээр дарж сурагчтай холбох эсвэл
                шинэ нэр оруулж сургана. Танигдсан нүүр дээр RL үнэлгээ өгч
                болно. «Ирц хадгалах» ирсэн сурагчдыг бүртгэнэ.
              </p>
            </div>
          </div>
          <div className="flex gap-3 rounded-xl border border-border bg-muted/30 p-4 dark:bg-white/[0.03]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
              <UserCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="font-medium text-foreground">2. Оюутан (selfie)</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Оюутан «Миний ирц» цэсэнд нэвтэрч, өөрийн нүүрний selfie аван
                өнөөдрийн ирцийг өөрөө өгнө.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-foreground">
            <BookOpen className="h-5 w-5 text-primary" />
            Анги сонгох
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Label className="text-foreground">Ангийн нэр</Label>
              <Select
                value={selectedClassId}
                onValueChange={(v) => {
                  setSelectedClassId(v);
                  handleReset();
                }}
              >
                <SelectTrigger className="mt-1">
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
            </div>
            {selectedClass && (
              <div className="text-sm text-muted-foreground">
                {classStudents.length} бүртгэлтэй сурагч
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {selectedClassId && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Camera className="h-5 w-5 text-primary" />
              Бүлгийн зураг — таних (recognizer)
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Файл эсвэл камераар оруулна. «Таних» дарсны дараа хайрцаг дээр дарж
              танигдаагүйг бүртгэнэ. Танигдсан дээр «Зөв» / «Буруу» нь RL
              шалгуурыг сайжруулахад тусална.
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
              <div className="flex flex-wrap gap-3 border-t border-border pt-4">
                {!saved ? (
                  <Button onClick={handleSaveAttendance} className="gap-2">
                    <Save className="h-4 w-4" />
                    Ирц хадгалах
                  </Button>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg bg-success/10 px-4 py-2">
                    <CheckCircle className="h-5 w-5 text-success" />
                    <p className="text-sm font-medium text-success">
                      Ирц амжилттай хадгалагдлаа!
                    </p>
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
              Ирц бүртгэхийн тулд эхлээд анги сонгоно уу
            </p>
          </CardContent>
        </Card>
      )}

      {classes.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12">
            <BookOpen className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">
              Эхлээд анги болон сурагчдыг бүртгэнэ үү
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
