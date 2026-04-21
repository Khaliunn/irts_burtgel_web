"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import {
  Camera,
  Loader2,
  RefreshCw,
  Check,
  X,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type AngleIcon = "front" | "left" | "right" | "up";

const CAPTURE_ANGLES: Array<{
  id: string;
  label: string;
  instruction: string;
  icon: AngleIcon;
}> = [
  {
    id: "front",
    label: "Урд талаас",
    instruction: "Камер руу шууд харна уу",
    icon: "front",
  },
  {
    id: "left_profile",
    label: "Зүүн тал",
    instruction: "Толгойгоо зүүн тийш бага зэрэг эргүүлнэ үү",
    icon: "left",
  },
  {
    id: "right_profile",
    label: "Баруун тал",
    instruction: "Толгойгоо баруун тийш бага зэрэг эргүүлнэ үү",
    icon: "right",
  },
  {
    id: "looking_up",
    label: "Дээш",
    instruction: "Толгойгоо бага зэрэг дээш өргөнө үү",
    icon: "up",
  },
];

function AngleIconGlyph({ icon, className }: { icon: AngleIcon; className?: string }) {
  switch (icon) {
    case "left":
      return <ArrowLeft className={className} />;
    case "right":
      return <ArrowRight className={className} />;
    case "up":
      return <ArrowUp className={className} />;
    default:
      return <User className={className} />;
  }
}

export interface StudentCameraCaptureProps {
  onComplete: (blobs: Blob[]) => void;
  onCancel?: () => void;
}

export function StudentCameraCapture({
  onComplete,
  onCancel,
}: StudentCameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [streaming, setStreaming] = useState(false);
  const [starting, setStarting] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [capturedBlobs, setCapturedBlobs] = useState<Blob[]>([]);
  const [isCapturing, setIsCapturing] = useState(false);
  const [flashAnim, setFlashAnim] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreaming(false);
  }, []);

  const attachStream = useCallback(async (stream: MediaStream) => {
    // Хэрэв video элемент хараахан render-лөгдөөгүй бол дараагийн frame-д дахин оролдно
    const tryAttach = async (): Promise<boolean> => {
      const video = videoRef.current;
      if (!video) return false;
      video.srcObject = stream;
      try {
        await video.play();
      } catch (err) {
        console.warn("video.play() failed", err);
      }
      return true;
    };

    if (await tryAttach()) return;
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    if (await tryAttach()) return;
    // эцсийн оролдлого
    await new Promise<void>((r) => setTimeout(r, 100));
    await tryAttach();
  }, []);

  const startCamera = useCallback(async () => {
    setError(null);
    setStarting(true);
    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setPermissionDenied(true);
        setError(
          "Таны хөтөч камер дэмжихгүй байна. Chrome/Edge ашиглана уу."
        );
        return;
      }

      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: "user",
          width: { ideal: 720 },
          height: { ideal: 960 },
        },
        audio: false,
      };

      let timedOut = false;
      const stream = await Promise.race([
        navigator.mediaDevices.getUserMedia(constraints),
        new Promise<never>((_, reject) =>
          window.setTimeout(() => {
            timedOut = true;
            reject(new Error("CAMERA_TIMEOUT"));
          }, 12000)
        ),
      ]);

      if (timedOut) {
        (stream as MediaStream).getTracks().forEach((t) => t.stop());
        throw new Error("CAMERA_TIMEOUT");
      }

      streamRef.current = stream;
      setStreaming(true);
      // videoRef attach нь render-ийн дараа. tryAttach хэд хэдэн удаа оролдоно.
      await attachStream(stream);
    } catch (e) {
      const name = (e as { name?: string } | null)?.name;
      const msg = (e as { message?: string } | null)?.message;
      setPermissionDenied(true);
      setError(
        msg === "CAMERA_TIMEOUT"
          ? "Камер асаах хугацаа хэтэрлээ. Дахин оролдоно уу."
          : name === "NotAllowedError"
            ? "Камерын зөвшөөрөл татгалзагдсан. Хөтчийн тохиргоонд Camera-г Allow болгоно уу."
            : name === "NotFoundError"
              ? "Камер олдсонгүй. Төхөөрөмж дээрээ камер байгаа эсэхийг шалгана уу."
              : name === "NotReadableError"
                ? "Камер өөр апп дээр ажиллаж байна. Zoom/Meet/Teams-ийг хаагаад дахин оролдоно уу."
                : "Камерт хандаж чадсангүй. Зөвшөөрөл болон төхөөрөмжөө шалгана уу."
      );
    } finally {
      setStarting(false);
    }
  }, [attachStream]);

  // Unmount дээр камер унтраана
  useEffect(() => stopCamera, [stopCamera]);

  const takePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || isCapturing) return;
    const video = videoRef.current;
    if (!video.videoWidth) return;

    setIsCapturing(true);

    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d")!;

    // Mirror (selfie preview-тэй ижил харагдахаар)
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0);
    ctx.restore();

    setFlashAnim(true);
    window.setTimeout(() => setFlashAnim(false), 200);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setIsCapturing(false);
          return;
        }
        const nextBlobs = [...capturedBlobs, blob];
        const nextCompleted = [...completedSteps, currentStep];
        setCapturedBlobs(nextBlobs);
        setCompletedSteps(nextCompleted);

        if (currentStep < CAPTURE_ANGLES.length - 1) {
          setCurrentStep(currentStep + 1);
          setIsCapturing(false);
        } else {
          stopCamera();
          setIsCapturing(false);
          onComplete(nextBlobs);
        }
      },
      "image/jpeg",
      0.92
    );
  }, [
    isCapturing,
    capturedBlobs,
    completedSteps,
    currentStep,
    stopCamera,
    onComplete,
  ]);

  const handleRestart = useCallback(() => {
    setPermissionDenied(false);
    setError(null);
    setCurrentStep(0);
    setCompletedSteps([]);
    setCapturedBlobs([]);
    void startCamera();
  }, [startCamera]);

  const currentAngle = CAPTURE_ANGLES[currentStep];
  const progressPct =
    (completedSteps.length / CAPTURE_ANGLES.length) * 100;

  return (
    <div className="flex w-full flex-col items-center gap-5">
      {/* Canvas үргэлж DOM-д (нуугдмал) */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Permission татгалзсан төлөв */}
      {permissionDenied && !streaming && (
        <div className="w-full max-w-md rounded-xl border bg-card p-6 text-center">
          <Camera className="mx-auto h-10 w-10 text-muted-foreground" />
          <p className="mt-3 font-medium text-foreground">
            Камерт холбогдож чадсангүй
          </p>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {error ?? "Камерын зөвшөөрлөө шалгаад дахин оролдоно уу."}
          </p>
          <Button
            onClick={handleRestart}
            variant="outline"
            className="mt-4 gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            Дахин оролдох
          </Button>
        </div>
      )}

      {/* Эхлэх товч (камер асаахын өмнө) */}
      {!streaming && !permissionDenied && (
        <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-xl border bg-card p-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <Camera className="h-7 w-7 text-muted-foreground" />
          </div>
          <div>
            <p className="font-medium text-foreground">Камераа бэлдэе</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Доорх товчийг дарахад хөтөч зөвшөөрөл асуух бөгөөд та «Allow»
              гэж хариулна уу.
            </p>
          </div>
          <Button
            onClick={() => void startCamera()}
            disabled={starting}
            size="lg"
            className="gap-2"
          >
            {starting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Камер асааж байна…
              </>
            ) : (
              <>
                <Camera className="h-4 w-4" />
                Камер асаах
              </>
            )}
          </Button>
        </div>
      )}

      {/* Камер асаалттай үе */}
      {streaming && (
        <>
          {/* Алхмын удирдамж */}
          <div className="w-full max-w-md">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-foreground">
                {currentAngle.label}
              </span>
              <span className="text-muted-foreground">
                {currentStep + 1} / {CAPTURE_ANGLES.length}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {currentAngle.instruction}
            </p>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="mt-2 flex gap-1.5">
              {CAPTURE_ANGLES.map((a, i) => {
                const done = completedSteps.includes(i);
                const active = currentStep === i;
                return (
                  <div
                    key={a.id}
                    className={`flex flex-1 items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors ${
                      done
                        ? "border-success/40 bg-success/5 text-success"
                        : active
                          ? "border-primary/40 bg-primary/5 text-primary"
                          : "border-transparent text-muted-foreground"
                    }`}
                  >
                    {done ? (
                      <Check className="h-3 w-3 shrink-0" />
                    ) : (
                      <AngleIconGlyph
                        icon={a.icon}
                        className="h-3 w-3 shrink-0"
                      />
                    )}
                    <span className="truncate">{a.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Камерын preview */}
          <div className="relative w-full max-w-md overflow-hidden rounded-xl border bg-black">
            <div className="aspect-[3/4] w-full">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
                style={{ transform: "scaleX(-1)" }}
              />
            </div>

            {/* Нүүрний зөөлөн зааварчилга */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-[70%] aspect-[3/4]">
                <div className="absolute inset-0 rounded-[50%] border border-white/40" />
              </div>
            </div>

            {/* Flash animation */}
            {flashAnim && (
              <div className="pointer-events-none absolute inset-0 bg-white/70 transition-opacity" />
            )}

            {/* Алхмын удирдамж (нүүрний зураг дээр) */}
            <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2">
              <div className="flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-xs text-white backdrop-blur">
                <AngleIconGlyph
                  icon={currentAngle.icon}
                  className="h-3.5 w-3.5"
                />
                <span>{currentAngle.instruction}</span>
              </div>
            </div>
          </div>

          {/* Алдааны мэдэгдэл */}
          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}

          {/* Зураг авах */}
          <div className="flex w-full max-w-md flex-col gap-2.5">
            <Button
              onClick={takePhoto}
              disabled={isCapturing}
              size="lg"
              className="h-12 gap-2 text-base"
            >
              {isCapturing ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Авч байна…
                </>
              ) : (
                <>
                  <Camera className="h-5 w-5" />
                  Зураг авах
                </>
              )}
            </Button>
            {onCancel && (
              <Button
                variant="ghost"
                onClick={() => {
                  stopCamera();
                  onCancel();
                }}
                className="gap-1.5 text-sm text-muted-foreground"
              >
                <X className="h-4 w-4" />
                Буцах
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
