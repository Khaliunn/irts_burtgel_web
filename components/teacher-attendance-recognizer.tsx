"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Loader2,
  Upload,
  Brain,
  ThumbsUp,
  ThumbsDown,
  ChevronDown,
  ChevronUp,
  Gauge,
  Camera,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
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
  getStudentsByClass,
  addStudent,
  addPhotoKeyToStudent,
  type Student,
  type UnrecognizedFace,
} from "@/lib/storage";
import {
  recognizeAttendance,
  cropFace,
  registerFaceForStudent,
  checkFaceCoreHealth,
  sendFaceRLFeedback,
  type RecognitionResult,
  type FaceBox,
} from "@/lib/face-recognition";

export type AttendanceSessionPayload = {
  results: RecognitionResult[];
  blob: Blob;
  unrecognizedFaces: UnrecognizedFace[];
};

function bboxToTuple(b: FaceBox): [number, number, number, number] {
  return [b.x, b.y, b.x + b.width, b.y + b.height];
}

function displayNameForIdentity(id: string, roster: Student[]): string {
  if (id === "Unknown") return "Танигдаагүй";
  const s = roster.find((x) => x.id === id);
  return s?.name ?? id;
}

interface TeacherAttendanceRecognizerProps {
  classId: string;
  students: Student[];
  onSessionUpdate: (payload: AttendanceSessionPayload | null) => void;
  onFaceRegistered: (studentId: string) => void;
  onRecognizeStart?: () => void;
}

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
  const [registering, setRegistering] = useState(false);

  const [activeUnknownIndex, setActiveUnknownIndex] = useState<number | null>(
    null
  );
  const [overlayLinkId, setOverlayLinkId] = useState("");
  const [overlayNewName, setOverlayNewName] = useState("");

  const [feedbackSent, setFeedbackSent] = useState<
    Record<number, "correct" | "wrong">
  >({});
  const [feedbackLoading, setFeedbackLoading] = useState<Record<number, boolean>>(
    {}
  );
  const [expandedTopK, setExpandedTopK] = useState<Record<number, boolean>>({});

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  const revokeUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const clearSession = useCallback(() => {
    revokeUrl();
    setImageSrc(null);
    setImageBlob(null);
    setResults([]);
    setThreshold(null);
    setActiveUnknownIndex(null);
    setOverlayLinkId("");
    setOverlayNewName("");
    setFeedbackSent({});
    setExpandedTopK({});
    onSessionUpdate(null);
  }, [onSessionUpdate, revokeUrl]);

  useEffect(() => {
    return () => revokeUrl();
  }, [revokeUrl]);

  const setBlobAndPreview = useCallback(
    (blob: Blob) => {
      revokeUrl();
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      setImageBlob(blob);
      setImageSrc(url);
      setResults([]);
      setThreshold(null);
      setFeedbackSent({});
      setExpandedTopK({});
      setActiveUnknownIndex(null);
      onRecognizeStart?.();
      onSessionUpdate(null);
    },
    [onRecognizeStart, onSessionUpdate, revokeUrl]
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

    results.forEach((r) => {
      const { bbox } = r.face;
      const known = r.student !== null;
      ctx.strokeStyle = known ? "#22c55e" : "#ef4444";
      ctx.lineWidth = 4;
      ctx.strokeRect(bbox.x, bbox.y, bbox.width, bbox.height);

      const text = `${r.label} (${(r.face.confidence * 100).toFixed(1)}%)`;
      ctx.font = "bold 22px sans-serif";
      const tw = ctx.measureText(text).width;
      const lh = 30;
      ctx.fillStyle = known ? "#22c55e" : "#ef4444";
      ctx.fillRect(bbox.x, bbox.y - lh - 2, tw + 10, lh);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(text, bbox.x + 5, bbox.y - 8);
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
      toast.error("Эхлээд зураг сонгоно уу эсвэл камераар авна уу.");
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
          "Нүүр таних сервер ажиллахгүй байна. face_recognition_core API (жишээ нь порт 8000) асаана уу."
        );
        return;
      }

      const roster = students;
      const { results: matchResults, threshold: th } =
        await recognizeAttendance(imageBlob, roster);

      if (matchResults.length === 0) {
        toast.error("Зургаас нүүр олдсонгүй. Дахин оролдоно уу.");
        setResults([]);
        onSessionUpdate(null);
        return;
      }

      const unknown: UnrecognizedFace[] = [];
      for (const result of matchResults) {
        if (result.student === null) {
          const cropBlob = await cropFace(img, result.face.bbox);
          const cropKey = `unrecognized-${crypto.randomUUID()}`;
          await savePhoto(cropKey, cropBlob);
          unknown.push({ cropKey });
        }
      }

      setResults(matchResults);
      setFeedbackSent({});
      setExpandedTopK({});
      if (th !== undefined) setThreshold(th);
      else setThreshold(null);

      onSessionUpdate({
        results: matchResults,
        blob: imageBlob,
        unrecognizedFaces: unknown,
      });

      const recognized = matchResults.filter((r) => r.student !== null);
      toast.success(
        `${matchResults.length} нүүр олдлоо, ${recognized.length} танигдлаа`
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

  const refreshAfterRegister = async () => {
    if (!imageBlob || !imageRef.current?.complete) return;
    const img = imageRef.current;
    const roster = await getStudentsByClass(classId);
    try {
      const { results: matchResults, threshold: th } =
        await recognizeAttendance(imageBlob, roster);
      const unknown: UnrecognizedFace[] = [];
      for (const result of matchResults) {
        if (result.student === null) {
          const cropBlob = await cropFace(img, result.face.bbox);
          const cropKey = `unrecognized-${crypto.randomUUID()}`;
          await savePhoto(cropKey, cropBlob);
          unknown.push({ cropKey });
        }
      }
      setResults(matchResults);
      setFeedbackSent({});
      setExpandedTopK({});
      if (th !== undefined) setThreshold(th);
      onSessionUpdate({
        results: matchResults,
        blob: imageBlob,
        unrecognizedFaces: unknown,
      });
    } catch (e) {
      console.error(e);
      toast.error("Дахин танихад алдаа гарлаа");
    }
  };

  const handleRegisterUnknown = async (
    index: number,
    mode: "link" | "new"
  ) => {
    if (!imageBlob || !imageRef.current) return;
    const r = results[index];
    if (!r || r.student !== null) return;

    const tuple = bboxToTuple(r.face.bbox);
    const img = imageRef.current;

    if (mode === "link") {
      if (!overlayLinkId) {
        toast.error("Сурагч сонгоно уу.");
        return;
      }
      setRegistering(true);
      try {
        const cropBlob = await cropFace(img, r.face.bbox);
        const cropKey = `unrecognized-${crypto.randomUUID()}`;
        await savePhoto(cropKey, cropBlob);
        await registerFaceForStudent(imageBlob, overlayLinkId, tuple);
        await addPhotoKeyToStudent(overlayLinkId, cropKey);
        onFaceRegistered(overlayLinkId);
        toast.success("AI загварт холбогдлоо. Дахин танина.");
        setActiveUnknownIndex(null);
        setOverlayLinkId("");
        await refreshAfterRegister();
      } catch {
        toast.error("Холбоход алдаа гарлаа");
      } finally {
        setRegistering(false);
      }
      return;
    }

    const name = overlayNewName.trim();
    if (!name) {
      toast.error("Нэр оруулна уу.");
      return;
    }
    setRegistering(true);
    try {
      const cropBlob = await cropFace(img, r.face.bbox);
      const cropKey = `unrecognized-${crypto.randomUUID()}`;
      await savePhoto(cropKey, cropBlob);
      const newStudent = await addStudent(name, classId, [], [cropKey]);
      await registerFaceForStudent(imageBlob, newStudent.id, tuple);
      onFaceRegistered(newStudent.id);
      toast.success(`"${name}" шинэ сурагч, AI загварт нэмэгдлээ.`);
      setActiveUnknownIndex(null);
      setOverlayNewName("");
      await refreshAfterRegister();
    } catch {
      toast.error("Бүртгэхэд алдаа гарлаа");
    } finally {
      setRegistering(false);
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
      if (data?.threshold !== undefined) {
        setThreshold(data.threshold);
      }
    } finally {
      setFeedbackLoading((prev) => ({ ...prev, [index]: false }));
    }
  };

  const onCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img || results.length === 0) return;

    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const isLandscape =
      img.naturalWidth / img.naturalHeight >
      canvas.clientWidth / canvas.clientHeight;
    let renderWidth: number;
    let renderHeight: number;
    let offsetX = 0;
    let offsetY = 0;
    if (isLandscape) {
      renderWidth = canvas.clientWidth;
      renderHeight = (img.naturalHeight / img.naturalWidth) * renderWidth;
      offsetY = (canvas.clientHeight - renderHeight) / 2;
    } else {
      renderHeight = canvas.clientHeight;
      renderWidth = (img.naturalWidth / img.naturalHeight) * renderHeight;
      offsetX = (canvas.clientWidth - renderWidth) / 2;
    }
    const scale = renderWidth / img.naturalWidth;

    let found = -1;
    for (let i = 0; i < results.length; i++) {
      const b = results[i].face.bbox;
      const boxX = b.x * scale + offsetX;
      const boxY = b.y * scale + offsetY;
      const boxW = b.width * scale;
      const boxH = b.height * scale;
      if (
        clickX >= boxX &&
        clickX <= boxX + boxW &&
        clickY >= boxY &&
        clickY <= boxY + boxH
      ) {
        found = i;
        break;
      }
    }

    if (found !== -1 && results[found].student === null) {
      setActiveUnknownIndex(found);
    } else {
      setActiveUnknownIndex(null);
    }
  };

  const handleTabChange = (v: string) => {
    if (v !== tab) {
      clearSession();
    }
    setTab(v);
  };

  return (
    <div className="flex flex-col gap-4">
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
        <TabsContent value="file" className="mt-4 space-y-3">
          <Input
            type="file"
            accept="image/*"
            className="max-w-md cursor-pointer"
            onChange={handleFileChange}
          />
          <p className="text-xs text-muted-foreground">
            Бүлгийн зургийг файлын төрлөөр оруулна. Дараа нь «Таних» дарна.
          </p>
        </TabsContent>
        <TabsContent value="camera" className="mt-4 space-y-3">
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
              <Upload className="mr-2 h-4 w-4" />
            )}
            Таних
          </Button>
          {threshold !== null && (
            <div className="flex items-center gap-2 rounded-lg border border-violet-500/30 bg-violet-500/10 px-3 py-1.5">
              <Brain className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <span className="text-xs font-medium text-violet-800 dark:text-violet-200">
                RL шалгуур
              </span>
              <span className="text-sm font-bold text-violet-950 dark:text-violet-100">
                {(threshold * 100).toFixed(1)}%
              </span>
            </div>
          )}
        </div>
      )}

      {imageSrc && (
        <div className="relative flex justify-center overflow-hidden rounded-xl border border-border bg-muted/20">
          <img ref={imageRef} src={imageSrc} alt="" className="hidden" />
          <canvas
            ref={canvasRef}
            onClick={onCanvasClick}
            className="max-h-[600px] max-w-full cursor-pointer object-contain"
          />
          {canvasRef.current &&
            imageRef.current &&
            activeUnknownIndex !== null &&
            results[activeUnknownIndex]?.student === null &&
            (() => {
              const canvas = canvasRef.current!;
              const img = imageRef.current!;
              const face = results[activeUnknownIndex]!.face.bbox;
              const isLandscape =
                img.naturalWidth / img.naturalHeight >
                canvas.clientWidth / canvas.clientHeight;
              let renderWidth: number;
              let renderHeight: number;
              let offsetX = 0;
              let offsetY = 0;
              if (isLandscape) {
                renderWidth = canvas.clientWidth;
                renderHeight =
                  (img.naturalHeight / img.naturalWidth) * renderWidth;
                offsetY = (canvas.clientHeight - renderHeight) / 2;
              } else {
                renderHeight = canvas.clientHeight;
                renderWidth =
                  (img.naturalWidth / img.naturalHeight) * renderHeight;
                offsetX = (canvas.clientWidth - renderWidth) / 2;
              }
              const scale = renderWidth / img.naturalWidth;
              const boxX = face.x * scale + offsetX;
              const boxY = face.y * scale + offsetY;
              const boxW = face.width * scale;
              const boxH = face.height * scale;

              return (
                <div
                  className="absolute z-20 animate-in fade-in zoom-in duration-200"
                  style={{
                    left: `${boxX + boxW / 2 - 140}px`,
                    top: `${boxY + boxH / 2 - 80}px`,
                    width: "280px",
                  }}
                >
                  <div className="rounded-xl border-2 border-primary/30 bg-card p-3 shadow-xl">
                    <p className="mb-2 text-[10px] font-bold uppercase text-muted-foreground">
                      Танигдаагүй — холбох эсвэл шинээр нэмэх
                    </p>
                    <div className="space-y-2">
                      <Label className="text-xs">Одоо байгаа сурагч</Label>
                      <Select
                        value={overlayLinkId}
                        onValueChange={setOverlayLinkId}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Сонгох" />
                        </SelectTrigger>
                        <SelectContent>
                          {students.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        size="sm"
                        className="w-full"
                        disabled={registering || !overlayLinkId}
                        onClick={() =>
                          void handleRegisterUnknown(activeUnknownIndex, "link")
                        }
                      >
                        {registering ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          "Холбох"
                        )}
                      </Button>
                      <div className="border-t border-border pt-2">
                        <Label className="text-xs">Шинэ сурагчийн нэр</Label>
                        <Input
                          className="mt-1 h-9"
                          placeholder="Нэр"
                          value={overlayNewName}
                          onChange={(e) => setOverlayNewName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              void handleRegisterUnknown(
                                activeUnknownIndex,
                                "new"
                              );
                            }
                            if (e.key === "Escape") setActiveUnknownIndex(null);
                          }}
                        />
                        <Button
                          size="sm"
                          className="mt-2 w-full"
                          variant="secondary"
                          disabled={registering || !overlayNewName.trim()}
                          onClick={() =>
                            void handleRegisterUnknown(
                              activeUnknownIndex,
                              "new"
                            )
                          }
                        >
                          Шинээр нэмэх
                        </Button>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full"
                        onClick={() => setActiveUnknownIndex(null)}
                      >
                        Хаах
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })()}
        </div>
      )}

      {imageSrc && results.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Улаан хайрцаг: танигдаагүй. Дээр нь дарж холбох эсвэл шинэ нэр оруулна.
          Ногоон: танигдсан — доор RL үнэлгээ өгч болно.
        </p>
      )}

      {results.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h3 className="text-sm font-semibold text-foreground">
              Илэрсэн нүүрүүд
            </h3>
            <Badge variant="secondary">{results.length}</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((face, index) => {
              const isUnknown = face.student === null;
              const feedback = feedbackSent[index];
              const isLoadingFb = feedbackLoading[index];
              const showTopK = expandedTopK[index];

              return (
                <div
                  key={index}
                  className={`rounded-xl border-2 p-0 overflow-hidden ${
                    isUnknown
                      ? "border-destructive/30 bg-destructive/5"
                      : "border-success/30 bg-success/5"
                  }`}
                >
                  <div
                    className={`flex items-center justify-between px-3 py-2 ${
                      isUnknown ? "bg-destructive/10" : "bg-success/10"
                    }`}
                  >
                    <span className="text-sm font-semibold text-foreground">
                      {isUnknown ? "Танигдаагүй" : face.student!.name}
                    </span>
                    <Badge variant="outline" className="text-xs">
                      {(face.face.confidence * 100).toFixed(1)}%
                    </Badge>
                  </div>
                  <div className="space-y-2 px-3 py-3">
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${
                          isUnknown ? "bg-destructive/70" : "bg-success"
                        }`}
                        style={{
                          width: `${Math.min(face.face.confidence * 100, 100)}%`,
                        }}
                      />
                    </div>

                    {!isUnknown && (
                      <div className="space-y-1.5">
                        <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                          <Brain className="h-3 w-3" /> RL үнэлгээ
                        </p>
                        {feedback ? (
                          <div
                            className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium ${
                              feedback === "correct"
                                ? "bg-success/15 text-success"
                                : "bg-destructive/15 text-destructive"
                            }`}
                          >
                            {feedback === "correct" ? (
                              <>
                                <ThumbsUp className="h-3.5 w-3.5" /> Зөв
                              </>
                            ) : (
                              <>
                                <ThumbsDown className="h-3.5 w-3.5" /> Буруу
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 flex-1 gap-1 text-xs border-success/40 text-success"
                              disabled={isLoadingFb}
                              onClick={() => void handleFeedback(index, true)}
                            >
                              {isLoadingFb ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <ThumbsUp className="h-3 w-3" />
                              )}
                              Зөв
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 flex-1 gap-1 text-xs border-destructive/40 text-destructive"
                              disabled={isLoadingFb}
                              onClick={() => void handleFeedback(index, false)}
                            >
                              <ThumbsDown className="h-3 w-3" />
                              Буруу
                            </Button>
                          </div>
                        )}
                      </div>
                    )}

                    {face.topK && face.topK.length > 0 && (
                      <div className="space-y-1">
                        <button
                          type="button"
                          className="flex w-full items-center gap-1 text-[10px] font-bold uppercase text-muted-foreground hover:text-foreground"
                          onClick={() =>
                            setExpandedTopK((p) => ({
                              ...p,
                              [index]: !p[index],
                            }))
                          }
                        >
                          <Gauge className="h-3 w-3" />
                          Ойролцоо дүн
                          {showTopK ? (
                            <ChevronUp className="ml-auto h-3 w-3" />
                          ) : (
                            <ChevronDown className="ml-auto h-3 w-3" />
                          )}
                        </button>
                        {showTopK && (
                          <div className="space-y-1">
                            {face.topK.map((cand, ci) => (
                              <div
                                key={ci}
                                className="flex items-center justify-between rounded bg-muted/50 px-2 py-1 text-xs"
                              >
                                <span
                                  className={
                                    cand.above_threshold
                                      ? "font-medium text-success"
                                      : "text-muted-foreground"
                                  }
                                >
                                  {displayNameForIdentity(cand.name, students)}
                                </span>
                                <span className="font-mono text-[11px]">
                                  {(cand.score * 100).toFixed(1)}%
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {isUnknown && (
                      <p className="text-[11px] text-muted-foreground">
                        Зураг дээрх улаан хайрцаг дээр дарж бүртгэнэ үү.
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
