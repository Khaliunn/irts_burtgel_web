"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  Loader2,
  Upload,
  Brain,
  ThumbsUp,
  ThumbsDown,
  Camera,
  CheckCircle2,
  UserCheck,
  UserX,
  UserPlus,
  Sparkles,
  Users,
  Link as LinkIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { CameraCapture } from "@/components/camera-capture";
import { savePhoto } from "@/lib/db";
import {
  addStudentWithId,
  addPhotoKeyToStudent,
  type Student,
  type UnrecognizedFace,
} from "@/lib/storage";
import { createStudentAccount } from "@/lib/auth";
import {
  recognizeAttendance,
  cropFace,
  registerFaceForStudent,
  checkFaceCoreHealth,
  sendFaceRLFeedback,
  type RecognitionResult,
  type FaceBox,
} from "@/lib/face-recognition";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export type AttendanceSessionPayload = {
  results: RecognitionResult[];
  blob: Blob;
  unrecognizedFaces: UnrecognizedFace[];
};

function bboxToTuple(b: FaceBox): [number, number, number, number] {
  return [b.x, b.y, b.x + b.width, b.y + b.height];
}

interface TeacherAttendanceRecognizerProps {
  classId: string;
  students: Student[];
  onSessionUpdate: (payload: AttendanceSessionPayload | null) => void;
  onFaceRegistered: (studentId: string) => void;
  onRecognizeStart?: () => void;
}

type UnknownMode = "new" | "link";

/** Танигдаагүй мөр тус бүрийн teacher-ийн оруулга. */
type UnknownDraft = {
  mode: UnknownMode;
  linkStudentId: string;
  newName: string;
  email: string;
  password: string;
};

const emptyDraft: UnknownDraft = {
  mode: "new",
  linkStudentId: "",
  newName: "",
  email: "",
  password: "",
};

export function TeacherAttendanceRecognizer({
  classId,
  students,
  onSessionUpdate,
  onFaceRegistered,
  onRecognizeStart,
}: TeacherAttendanceRecognizerProps) {
  const [tab, setTab] = useState("file");
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [results, setResults] = useState<RecognitionResult[]>([]);
  const [threshold, setThreshold] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [registeringIndex, setRegisteringIndex] = useState<number | null>(null);

  const [unknownPreviews, setUnknownPreviews] = useState<Record<number, string>>({});
  const [drafts, setDrafts] = useState<Record<number, UnknownDraft>>({});

  const [feedbackSent, setFeedbackSent] = useState<
    Record<number, "correct" | "wrong">
  >({});
  const [feedbackLoading, setFeedbackLoading] = useState<Record<number, boolean>>(
    {}
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const objectUrlRef = useRef<string | null>(null);
  const previewUrlsRef = useRef<string[]>([]);
  const resultsRef = useRef<RecognitionResult[]>([]);

  useEffect(() => {
    resultsRef.current = results;
  }, [results]);

  const getDraft = useCallback(
    (i: number): UnknownDraft => drafts[i] ?? emptyDraft,
    [drafts]
  );

  const patchDraft = useCallback((i: number, patch: Partial<UnknownDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [i]: { ...emptyDraft, ...(prev[i] ?? {}), ...patch },
    }));
  }, []);

  const revokeUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const revokePreviews = useCallback(() => {
    previewUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    previewUrlsRef.current = [];
  }, []);

  const clearSession = useCallback(() => {
    revokeUrl();
    revokePreviews();
    setImageSrc(null);
    setImageBlob(null);
    setResults([]);
    setThreshold(null);
    setUnknownPreviews({});
    setDrafts({});
    setFeedbackSent({});
    onSessionUpdate(null);
  }, [onSessionUpdate, revokeUrl, revokePreviews]);

  useEffect(() => {
    return () => {
      revokeUrl();
      revokePreviews();
    };
  }, [revokeUrl, revokePreviews]);

  const setBlobAndPreview = useCallback(
    (blob: Blob) => {
      revokeUrl();
      revokePreviews();
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      setImageBlob(blob);
      setImageSrc(url);
      setResults([]);
      setThreshold(null);
      setUnknownPreviews({});
      setDrafts({});
      setFeedbackSent({});
      onRecognizeStart?.();
      onSessionUpdate(null);
    },
    [onRecognizeStart, onSessionUpdate, revokeUrl, revokePreviews]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setBlobAndPreview(f);
    e.target.value = "";
  };

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img?.naturalWidth) return;

    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(img, 0, 0);

    results.forEach((r, index) => {
      const { bbox } = r.face;
      const known = r.student !== null;
      const color = known ? "#16a34a" : "#dc2626";
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.strokeRect(bbox.x, bbox.y, bbox.width, bbox.height);

      const label = `${index + 1}`;
      ctx.font = "bold 20px system-ui, sans-serif";
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = color;
      ctx.fillRect(bbox.x, bbox.y - 26, tw + 14, 24);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(label, bbox.x + 7, bbox.y - 8);
    });
  }, [results]);

  useEffect(() => {
    if (!imageSrc || !imageRef.current) return;
    const img = imageRef.current;
    const run = () => drawCanvas();
    if (img.complete) run();
    else img.addEventListener("load", run);
    return () => img.removeEventListener("load", run);
  }, [imageSrc, results, drawCanvas]);

  const runRecognize = async () => {
    if (!imageBlob) {
      toast.error("Эхлээд зураг сонгоно уу.");
      return;
    }
    const img = imageRef.current;
    if (!img?.complete || !img.naturalWidth) {
      toast.error("Зураг ачаалахыг хүлээнэ үү.");
      return;
    }

    setLoading(true);
    onRecognizeStart?.();
    try {
      const coreOk = await checkFaceCoreHealth();
      if (!coreOk) {
        toast.error(
          "Нүүр таних сервер ажиллахгүй байна. face_recognition_core API-г асаана уу."
        );
        return;
      }

      const { results: matchResults, threshold: th } =
        await recognizeAttendance(imageBlob, students);

      if (matchResults.length === 0) {
        toast.error("Зургаас нүүр олдсонгүй.");
        setResults([]);
        onSessionUpdate(null);
        return;
      }

      revokePreviews();
      const unknownList: UnrecognizedFace[] = [];
      const previews: Record<number, string> = {};
      const newPreviewUrls: string[] = [];

      for (let i = 0; i < matchResults.length; i++) {
        const r = matchResults[i];
        if (r.student === null) {
          const cropBlob = await cropFace(img, r.face.bbox);
          const cropKey = `unrecognized-${crypto.randomUUID()}`;
          await savePhoto(cropKey, cropBlob);
          unknownList.push({ cropKey });
          const previewUrl = URL.createObjectURL(cropBlob);
          newPreviewUrls.push(previewUrl);
          previews[i] = previewUrl;
        }
      }
      previewUrlsRef.current = newPreviewUrls;

      setResults(matchResults);
      setUnknownPreviews(previews);
      setDrafts({});
      setFeedbackSent({});
      setThreshold(th ?? null);

      onSessionUpdate({
        results: matchResults,
        blob: imageBlob,
        unrecognizedFaces: unknownList,
      });

      const recognized = matchResults.filter((r) => r.student !== null).length;
      toast.success(
        `${matchResults.length} нүүр илэрлээ — ${recognized} таньсан`
      );
    } catch (err) {
      console.error(err);
      toast.error("Нүүр таних үед алдаа гарлаа");
      setResults([]);
      onSessionUpdate(null);
    } finally {
      setLoading(false);
    }
  };

  const refreshAfterRegister = useCallback(async () => {
    if (!imageBlob || !imageRef.current) return;
    const latest = resultsRef.current;
    const remaining: UnrecognizedFace[] = [];
    for (let i = 0; i < latest.length; i++) {
      const r = latest[i];
      if (r.student !== null) continue;
      const cropBlob = await cropFace(imageRef.current, r.face.bbox);
      const cropKey = `unrecognized-${crypto.randomUUID()}`;
      await savePhoto(cropKey, cropBlob);
      remaining.push({ cropKey });
    }
    onSessionUpdate({
      results: latest,
      blob: imageBlob,
      unrecognizedFaces: remaining,
    });
  }, [imageBlob, onSessionUpdate]);

  /** Байгаа сурагчтай холбох */
  const assignLink = async (index: number) => {
    const studentId = getDraft(index).linkStudentId;
    if (!studentId) {
      toast.error("Сурагч сонгоно уу.");
      return;
    }
    if (!imageBlob || !imageRef.current) return;
    const r = results[index];
    if (!r || r.student !== null) return;

    setRegisteringIndex(index);
    try {
      const tuple = bboxToTuple(r.face.bbox);
      const img = imageRef.current;
      const cropBlob = await cropFace(img, r.face.bbox);
      const cropKey = `unrecognized-${crypto.randomUUID()}`;
      await savePhoto(cropKey, cropBlob);
      await registerFaceForStudent(imageBlob, studentId, tuple);
      await addPhotoKeyToStudent(studentId, cropKey);

      const target = students.find((s) => s.id === studentId);
      setResults((prev) =>
        prev.map((x, i) =>
          i === index
            ? { ...x, student: target ?? null, label: target?.name ?? x.label }
            : x
        )
      );
      onFaceRegistered(studentId);
      toast.success(`${target?.name ?? "Сурагч"} AI-д сургагдаж, ирсэн гэж тэмдэглэгдлээ`);
      await refreshAfterRegister();
    } catch (e) {
      console.error(e);
      toast.error("AI загварт сургахад алдаа гарлаа");
    } finally {
      setRegisteringIndex(null);
    }
  };

  /** Шинэ сурагч үүсгэж (Firebase Auth акаунттайгаар), AI-д сургах */
  const assignNew = async (index: number) => {
    const draft = getDraft(index);
    const name = draft.newName.trim();
    const email = draft.email.trim();
    const password = draft.password.trim();

    if (!name) {
      toast.error("Сурагчийн нэрийг оруулна уу.");
      return;
    }
    if (!email) {
      toast.error("Имэйл хаягийг оруулна уу.");
      return;
    }
    if (!isValidEmail(email)) {
      toast.error("Имэйл хаягийн формат буруу байна.");
      return;
    }
    if (!password) {
      toast.error("Нууц үг оруулна уу.");
      return;
    }
    if (password.length < 6) {
      toast.error("Нууц үг хамгийн багадаа 6 тэмдэгт байх ёстой.");
      return;
    }

    if (!imageBlob || !imageRef.current) return;
    const r = results[index];
    if (!r || r.student !== null) return;

    setRegisteringIndex(index);
    try {
      const account = await createStudentAccount({
        name,
        email,
        password,
        classId,
      });
      if (!account.success) {
        toast.error(account.error);
        return;
      }
      const studentId = account.uid;

      const tuple = bboxToTuple(r.face.bbox);
      const img = imageRef.current;
      const cropBlob = await cropFace(img, r.face.bbox);
      const cropKey = `unrecognized-${crypto.randomUUID()}`;
      await savePhoto(cropKey, cropBlob);
      const newStudent = await addStudentWithId(
        studentId,
        name,
        classId,
        [],
        [cropKey]
      );
      await registerFaceForStudent(imageBlob, newStudent.id, tuple);

      setResults((prev) =>
        prev.map((x, i) =>
          i === index
            ? { ...x, student: newStudent, label: newStudent.name }
            : x
        )
      );
      onFaceRegistered(newStudent.id);

      try {
        if (typeof navigator !== "undefined" && navigator.clipboard) {
          await navigator.clipboard.writeText(
            `${name}\nИмэйл: ${account.email}\nНууц үг: ${account.password}`
          );
        }
      } catch {
        /* clipboard denied — толгой бүү эвд */
      }

      toast.success(`${name} — бүртгэгдэж AI-д сурлаа`, {
        description: `Имэйл: ${account.email} · Нууц үг: ${account.password}\n(Нэвтрэх мэдээлэл санах ойд хуулагдлаа)`,
        duration: 12000,
      });
      await refreshAfterRegister();
    } catch (e) {
      console.error(e);
      toast.error("Шинэ сурагч бүртгэхэд алдаа гарлаа");
    } finally {
      setRegisteringIndex(null);
    }
  };

  const handleFeedback = async (index: number, correct: boolean) => {
    const r = results[index];
    if (!r?.student) return;
    setFeedbackLoading((prev) => ({ ...prev, [index]: true }));
    try {
      const data = await sendFaceRLFeedback(correct, r.face.confidence);
      setFeedbackSent((prev) => ({
        ...prev,
        [index]: correct ? "correct" : "wrong",
      }));
      if (data?.threshold !== undefined) setThreshold(data.threshold);
    } finally {
      setFeedbackLoading((prev) => ({ ...prev, [index]: false }));
    }
  };

  const handleTabChange = (v: string) => {
    if (v !== tab) clearSession();
    setTab(v);
  };

  const knownResults = results.filter((r) => r.student !== null);
  const unknownResultIndices = results
    .map((r, i) => ({ r, i }))
    .filter((x) => x.r.student === null);

  const presentStudentIds = useMemo(
    () => new Set(knownResults.map((r) => r.student!.id)),
    [knownResults]
  );

  const absentStudents = students.filter((s) => !presentStudentIds.has(s.id));

  return (
    <div className="flex flex-col gap-5">
      <Tabs value={tab} onValueChange={handleTabChange} className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="file" className="gap-2">
            <Upload className="h-4 w-4" />
            Файлаас
          </TabsTrigger>
          <TabsTrigger value="camera" className="gap-2">
            <Camera className="h-4 w-4" />
            Камера
          </TabsTrigger>
        </TabsList>
        <TabsContent value="file" className="mt-4 space-y-2">
          <Input
            type="file"
            accept="image/*"
            className="max-w-md cursor-pointer"
            onChange={handleFileChange}
          />
          <p className="text-xs text-muted-foreground">
            Бүх сурагч багтсан бүлгийн зургийг оруулна уу.
          </p>
        </TabsContent>
        <TabsContent value="camera" className="mt-4 space-y-2">
          {!imageSrc ? (
            <CameraCapture
              showPreview={false}
              onCapture={(blob) => setBlobAndPreview(blob)}
            />
          ) : (
            <Button variant="outline" size="sm" onClick={clearSession}>
              Камерын зургийг цэвэрлэх
            </Button>
          )}
        </TabsContent>
      </Tabs>

      {imageSrc && (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void runRecognize()} disabled={loading}>
            {loading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="mr-2 h-4 w-4" />
            )}
            Таних
          </Button>
          {threshold !== null && (
            <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
              <Brain className="h-3.5 w-3.5" />
              <span>RL шалгуур</span>
              <span className="font-mono text-sm text-foreground">
                {(threshold * 100).toFixed(1)}%
              </span>
            </div>
          )}
        </div>
      )}

      {imageSrc && (
        <div className="overflow-hidden rounded-lg border bg-muted/20">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={imageRef} src={imageSrc} alt="" className="hidden" />
          <canvas
            ref={canvasRef}
            className="mx-auto block max-h-[560px] max-w-full object-contain"
          />
        </div>
      )}

      {results.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {/* Ирсэн сурагчид */}
          <div className="rounded-lg border bg-card">
            <div className="flex items-center justify-between border-b px-4 py-2.5">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-success" />
                <h3 className="text-sm font-medium">Ирсэн</h3>
              </div>
              <Badge variant="outline" className="font-mono text-xs">
                {knownResults.length}
              </Badge>
            </div>
            <div className="max-h-64 space-y-1 overflow-y-auto p-3">
              {knownResults.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  Одоогоор нэг ч сурагч танигдаагүй байна.
                </p>
              ) : (
                knownResults.map((r, idx) => {
                  const originalIndex = results.findIndex((x) => x === r);
                  const feedback = feedbackSent[originalIndex];
                  const loadingFb = feedbackLoading[originalIndex];
                  return (
                    <div
                      key={r.student!.id + idx}
                      className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/50"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                      <span className="flex-1 truncate text-sm">
                        {r.student!.name}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {(r.face.confidence * 100).toFixed(0)}%
                      </span>
                      {feedback ? (
                        <span
                          className={`text-xs ${
                            feedback === "correct"
                              ? "text-success"
                              : "text-destructive"
                          }`}
                        >
                          {feedback === "correct" ? "✓" : "✗"}
                        </span>
                      ) : (
                        <div className="flex gap-0.5">
                          <button
                            type="button"
                            disabled={loadingFb}
                            onClick={() => void handleFeedback(originalIndex, true)}
                            className="rounded p-1 text-muted-foreground hover:bg-success/10 hover:text-success disabled:opacity-40"
                            aria-label="Зөв"
                          >
                            <ThumbsUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={loadingFb}
                            onClick={() => void handleFeedback(originalIndex, false)}
                            className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                            aria-label="Буруу"
                          >
                            <ThumbsDown className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Ирээгүй сурагчид */}
          <div className="rounded-lg border bg-card">
            <div className="flex items-center justify-between border-b px-4 py-2.5">
              <div className="flex items-center gap-2">
                <UserX className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-medium">Одоогоор ирээгүй</h3>
              </div>
              <Badge variant="outline" className="font-mono text-xs">
                {absentStudents.length}
              </Badge>
            </div>
            <div className="max-h-64 space-y-1 overflow-y-auto p-3">
              {absentStudents.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  Ангийн бүх сурагч таньсан байна.
                </p>
              ) : (
                absentStudents.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center gap-3 rounded-md px-2 py-1.5 text-sm text-muted-foreground"
                  >
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-muted-foreground/40" />
                    <span className="flex-1 truncate">{s.name}</span>
                    {s.photoKeys?.length === 0 && (
                      <span className="text-[10px] uppercase tracking-wide text-amber-600">
                        царайгүй
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Танигдаагүй царайнууд */}
      {results.length > 0 && unknownResultIndices.length > 0 && (
        <div className="rounded-lg border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-medium">Танигдаагүй царайнууд</h3>
              <Badge variant="outline" className="font-mono text-xs">
                {unknownResultIndices.length}
              </Badge>
            </div>
          </div>

          <div className="divide-y">
            {unknownResultIndices.map(({ r, i }) => {
              const draft = getDraft(i);
              const previewUrl = unknownPreviews[i];
              const isRegistering = registeringIndex === i;

              const alreadyLinkedIds = new Set(
                Object.entries(drafts)
                  .filter(
                    ([k, d]) =>
                      Number(k) !== i &&
                      d.mode === "link" &&
                      d.linkStudentId
                  )
                  .map(([, d]) => d.linkStudentId)
              );
              const availableStudents = absentStudents.filter(
                (s) => !alreadyLinkedIds.has(s.id)
              );

              const nameValid = draft.newName.trim().length > 0;
              const emailValid = isValidEmail(draft.email.trim());
              const passwordValid = draft.password.trim().length >= 6;
              const newFormValid = nameValid && emailValid && passwordValid;

              return (
                <div key={i} className="px-4 py-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-destructive/10 text-xs font-mono font-medium text-destructive">
                      {i + 1}
                    </div>
                    {previewUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={previewUrl}
                        alt=""
                        className="h-14 w-14 shrink-0 rounded-md object-cover"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">
                        Танигдаагүй царай #{i + 1}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Үйлдлийг сонгоно уу
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md border bg-muted/40 px-2 py-0.5 font-mono text-xs text-muted-foreground">
                      {(r.face.confidence * 100).toFixed(0)}%
                    </span>
                  </div>

                  <Tabs
                    value={draft.mode}
                    onValueChange={(v) =>
                      patchDraft(i, { mode: v as UnknownMode })
                    }
                    className="mt-3"
                  >
                    <TabsList className="grid w-full max-w-md grid-cols-2">
                      <TabsTrigger value="new" className="gap-1.5 text-xs">
                        <UserPlus className="h-3.5 w-3.5" />
                        Шинэ сурагч бүртгэх
                      </TabsTrigger>
                      <TabsTrigger value="link" className="gap-1.5 text-xs">
                        <LinkIcon className="h-3.5 w-3.5" />
                        Байгаа сурагчтай холбох
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="new" className="mt-3 space-y-2">
                      <div className="grid gap-2 sm:grid-cols-3">
                        <Input
                          placeholder="Бүтэн нэр*"
                          className="h-10"
                          value={draft.newName}
                          onChange={(e) =>
                            patchDraft(i, { newName: e.target.value })
                          }
                          autoComplete="off"
                        />
                        <Input
                          placeholder="Имэйл*"
                          className="h-10"
                          value={draft.email}
                          onChange={(e) =>
                            patchDraft(i, { email: e.target.value })
                          }
                          type="email"
                          autoComplete="off"
                        />
                        <Input
                          placeholder="Нууц үг (6+)*"
                          className="h-10"
                          value={draft.password}
                          onChange={(e) =>
                            patchDraft(i, { password: e.target.value })
                          }
                          type="text"
                          autoComplete="off"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] text-muted-foreground">
                          Акаунт үүсгэж, энэ царайг AI-д сургана. Бүх талбар
                          заавал.
                        </p>
                        <Button
                          onClick={() => void assignNew(i)}
                          disabled={isRegistering || !newFormValid}
                          className="h-9 gap-1.5"
                        >
                          {isRegistering ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <UserPlus className="h-4 w-4" />
                          )}
                          Бүртгэх
                        </Button>
                      </div>
                    </TabsContent>

                    <TabsContent value="link" className="mt-3 space-y-2">
                      <Select
                        value={draft.linkStudentId}
                        onValueChange={(v) =>
                          patchDraft(i, { linkStudentId: v })
                        }
                      >
                        <SelectTrigger className="h-10">
                          <SelectValue placeholder="Ирээгүй сурагчаас сонгоно уу" />
                        </SelectTrigger>
                        <SelectContent>
                          {availableStudents.length === 0 ? (
                            <div className="px-2 py-1.5 text-xs text-muted-foreground">
                              Боломжит сурагч алга
                            </div>
                          ) : (
                            availableStudents.map((s) => (
                              <SelectItem key={s.id} value={s.id}>
                                {s.name}
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] text-muted-foreground">
                          Сонгосон сурагчтай энэ царайг холбож AI-д нэмнэ.
                        </p>
                        <Button
                          onClick={() => void assignLink(i)}
                          disabled={isRegistering || !draft.linkStudentId}
                          className="h-9 gap-1.5"
                          variant="secondary"
                        >
                          {isRegistering ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <LinkIcon className="h-4 w-4" />
                          )}
                          Холбох
                        </Button>
                      </div>
                    </TabsContent>
                  </Tabs>
                </div>
              );
            })}
          </div>

          <div className="border-t bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
            <Users className="mr-1 inline h-3 w-3" />
            «Шинэ сурагч бүртгэх» — имэйл/нууц үг бүхий нэвтрэх эрх үүсч, царай
            AI загварт шууд сурна. «Байгаа сурагчтай холбох» — тухайн царайг
            ирээгүй сурагчтай холбож, цаашид автоматаар таниулна.
          </div>
        </div>
      )}
    </div>
  );
}
