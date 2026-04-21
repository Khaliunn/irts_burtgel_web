"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { Camera, Loader2, RefreshCw, CheckCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";

// ---- Capture angles (4 өнцөг) ----
const CAPTURE_ANGLES = [
  {
    id: "front",
    label: "Урд талаас",
    instruction: "Камер руу шууд хар",
    icon: "👤",
  },
  {
    id: "left_profile",
    label: "Зүүн профайл",
    instruction: "Толгойгоо зүүн тийш эргүүл",
    icon: "👈",
  },
  {
    id: "right_profile",
    label: "Баруун профайл",
    instruction: "Толгойгоо баруун тийш эргүүл",
    icon: "👉",
  },
  {
    id: "looking_up",
    label: "Дээш харах",
    instruction: "Толгойгоо бага зэрэг дээш өргө",
    icon: "👆",
  },
];

// ---- Face Oval Overlay ----
function FaceOvalOverlay({
  instruction,
  angleIcon,
}: {
  instruction: string;
  angleIcon: string;
}) {
  return (
    <div className="absolute inset-0 pointer-events-none">
      <svg
        className="w-full h-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <defs>
          <mask id="sc-oval-mask">
            <rect x="0" y="0" width="100" height="100" fill="white" />
            <ellipse cx="50" cy="45" rx="22" ry="30" fill="black" />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100"
          height="100"
          fill="rgba(0,0,0,0.55)"
          mask="url(#sc-oval-mask)"
        />
        <ellipse
          cx="50"
          cy="45"
          rx="22"
          ry="30"
          fill="none"
          stroke="#22c55e"
          strokeWidth="0.5"
          strokeDasharray="2,1"
        />
      </svg>
      <div className="absolute bottom-4 left-0 right-0 text-center">
        <div className="inline-flex items-center gap-2 bg-background/90 backdrop-blur-sm px-4 py-2 rounded-full border shadow-lg">
          <span className="text-2xl">{angleIcon}</span>
          <span className="text-sm font-medium text-foreground">
            {instruction}
          </span>
        </div>
      </div>
    </div>
  );
}

// ---- Capture Progress ----
function CaptureProgress({
  currentStep,
  completedSteps,
}: {
  currentStep: number;
  completedSteps: number[];
}) {
  return (
    <div className="w-full">
      <div className="flex items-center justify-between">
        {CAPTURE_ANGLES.map((angle, index) => {
          const isCompleted = completedSteps.includes(index);
          const isCurrent = currentStep === index;
          return (
            <div key={angle.id} className="flex flex-col items-center gap-1">
              <div
                className={[
                  "w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-300",
                  isCompleted
                    ? "bg-green-500 text-white"
                    : isCurrent
                    ? "bg-primary text-primary-foreground ring-4 ring-primary/25"
                    : "bg-muted text-muted-foreground",
                ].join(" ")}
              >
                {isCompleted ? (
                  <CheckCircle className="w-4 h-4" />
                ) : (
                  index + 1
                )}
              </div>
              <span
                className={[
                  "text-[10px] font-medium text-center max-w-[60px] leading-tight",
                  isCurrent ? "text-primary" : "text-muted-foreground",
                ].join(" ")}
              >
                {angle.label}
              </span>
            </div>
          );
        })}
      </div>
      {/* Progress bar */}
      <div className="relative mt-3 h-1 bg-muted rounded-full">
        <div
          className="absolute top-0 left-0 h-1 bg-green-500 rounded-full transition-all duration-500"
          style={{
            width: `${(completedSteps.length / CAPTURE_ANGLES.length) * 100}%`,
          }}
        />
      </div>
    </div>
  );
}

// ---- Main Component ----
export interface StudentCameraCaptureProps {
  /** 4 өнцгийн бүх зургийг авсны дараа дуудагдана */
  onComplete: (blobs: Blob[]) => void;
  /** Цуцлах үед (хаалтын товчид) дуудагдана */
  onCancel?: () => void;
}

export function StudentCameraCapture({
  onComplete,
  onCancel,
}: StudentCameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [streaming, setStreaming] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [capturedBlobs, setCapturedBlobs] = useState<Blob[]>([]);
  const [isCapturing, setIsCapturing] = useState(false);
  const [flashAnim, setFlashAnim] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const stopCamera = useCallback(() => {
    if (videoRef.current?.srcObject) {
      (videoRef.current.srcObject as MediaStream)
        .getTracks()
        .forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    setStreaming(false);
  }, []);

  const startCamera = useCallback(async () => {
    try {
      setError(null);
      setStarting(true);
      if (!navigator?.mediaDevices?.getUserMedia) {
        setHasPermission(false);
        setError(
          "Энэ төхөөрөмж/хөтөч камер дэмжихгүй байна. Өөр төхөөрөмж эсвэл Chrome ашиглана уу."
        );
        return;
      }

      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: "user",
          width: { ideal: 720 },
          height: { ideal: 960 },
        },
      };

      // Some browsers hang on getUserMedia; use Promise.race timeout (without mutating constraints).
      let timedOut = false;
      const timeoutMs = 12000;
      const stream = await Promise.race([
        navigator.mediaDevices.getUserMedia(constraints),
        new Promise<never>((_, reject) =>
          window.setTimeout(() => {
            timedOut = true;
            reject(new Error("CAMERA_TIMEOUT"));
          }, timeoutMs)
        ),
      ]);

      // If the getUserMedia resolves after we timed out, stop tracks immediately.
      if (timedOut) {
        (stream as MediaStream).getTracks().forEach((t) => t.stop());
        throw new Error("CAMERA_TIMEOUT");
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch (playErr) {
          console.warn("Video play() failed:", playErr);
          // Keep stream; user can still capture if video renders.
        }
        setStreaming(true);
        setHasPermission(true);
      }
    } catch (e) {
      setHasPermission(false);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const name = (e as any)?.name as string | undefined;
      const msg = (e as any)?.message as string | undefined;
      setError(
        msg === "CAMERA_TIMEOUT"
          ? "Камер асаах хугацаа хэтэрлээ. «Камер асаах»-ыг дахин дарна уу."
          : name === "NotAllowedError"
            ? "Камерын зөвшөөрөл татгалзагдсан байна. Browser settings дээр Camera-г Allow болгоно уу."
            : name === "NotFoundError"
              ? "Камер олдсонгүй. Төхөөрөмж дээр камер байгаа эсэхээ шалгана уу."
              : name === "NotReadableError"
                ? "Камер өөр апп дээр ашиглагдаж байна. Zoom/Teams зэрэг ашиглаж байгаа апп-аа хаагаад дахин оролдоно уу."
                : "Камерт хандах боломжгүй байна. Камерын зөвшөөрөл/төхөөрөмжөө шалгана уу."
      );
    } finally {
      setStarting(false);
    }
  }, []);

  // Камерийг user gesture (товч) дээр асаана. Unmount үед зогсооно.
  useEffect(() => stopCamera, [stopCamera]);

  const takePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || isCapturing) return;
    setIsCapturing(true);

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d")!;

    // Mirror effect хадгалах (selfie camera)
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0);
    ctx.restore();

    // Flash animation
    setFlashAnim(true);
    setTimeout(() => setFlashAnim(false), 300);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setIsCapturing(false);
          return;
        }

        const newBlobs = [...capturedBlobs, blob];
        const newCompleted = [...completedSteps, currentStep];

        setCapturedBlobs(newBlobs);
        setCompletedSteps(newCompleted);

        if (currentStep < CAPTURE_ANGLES.length - 1) {
          // Дараагийн алхам
          setCurrentStep(currentStep + 1);
          setIsCapturing(false);
        } else {
          // Бүгд дууслаа → камер зогсоож callback дуудна
          stopCamera();
          setIsCapturing(false);
          onComplete(newBlobs);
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
    setCurrentStep(0);
    setCompletedSteps([]);
    setCapturedBlobs([]);
    setError(null);
    startCamera();
  }, [startCamera]);

  // Камер асаагаагүй үед (эсвэл эхлүүлэх гэж байгаа үед)
  if (!streaming && hasPermission !== false) {
    return (
      <div className="flex flex-col items-center justify-center py-10 gap-3">
        {starting ? (
          <>
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">
              Камер асааж байна...
            </p>
          </>
        ) : (
          <>
            <Camera className="w-12 h-12 text-muted-foreground" />
            <p className="font-semibold text-foreground">Камер асаах</p>
            <p className="text-sm text-muted-foreground max-w-xs text-center">
              Камерын зөвшөөрөл асуувал “Allow” гэж зөвшөөрнө үү.
            </p>
            <Button onClick={startCamera} className="gap-2">
              <Camera className="w-4 h-4" />
              Камер асаах
            </Button>
          </>
        )}
      </div>
    );
  }

  // Зөвшөөрөл татгалзсан
  if (hasPermission === false) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-center gap-3">
        <Camera className="w-12 h-12 text-muted-foreground" />
        <p className="font-semibold text-foreground">
          Камерын хандалт шаардлагатай
        </p>
        <p className="text-sm text-muted-foreground max-w-xs">
          {error ||
            "Өгөгдлийн санд нүүр царайн зураг авахын тулд камерын хандалтыг зөвшөөрнө үү."}
        </p>
        <Button onClick={handleRestart} variant="outline" className="gap-2">
          <RefreshCw className="w-4 h-4" />
          Дахин оролдох
        </Button>
      </div>
    );
  }

  const currentAngle = CAPTURE_ANGLES[currentStep];

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      {/* Canvas (hidden) */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Progress */}
      <CaptureProgress
        currentStep={currentStep}
        completedSteps={completedSteps}
      />

      {/* Camera view */}
      <div className="relative w-full max-w-sm aspect-[3/4] rounded-2xl overflow-hidden bg-black shadow-xl">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover"
          style={{ transform: "scaleX(-1)" }}
        />

        {/* Face oval overlay */}
        <FaceOvalOverlay
          instruction={currentAngle.instruction}
          angleIcon={currentAngle.icon}
        />

        {/* Flash effect */}
        {flashAnim && (
          <div className="absolute inset-0 bg-white/60 pointer-events-none rounded-2xl" />
        )}
      </div>

      {/* Error */}
      {error && (
        <p className="text-sm text-destructive bg-destructive/10 px-4 py-2 rounded-lg">
          {error}
        </p>
      )}

      {/* Capture button */}
      <Button
        onClick={takePhoto}
        disabled={isCapturing || !streaming}
        size="lg"
        className="w-full max-w-sm h-14 text-base font-semibold gap-2"
      >
        {isCapturing ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Зураг авч байна...
          </>
        ) : (
          <>
            <Camera className="w-5 h-5" />
            {currentAngle.label} авах
          </>
        )}
      </Button>

      {/* Step counter */}
      <div className="flex items-center justify-between w-full max-w-sm">
        <p className="text-xs text-muted-foreground">
          Алхам {currentStep + 1} / {CAPTURE_ANGLES.length}
        </p>
        {onCancel && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              stopCamera();
              onCancel();
            }}
            className="gap-1 text-xs text-muted-foreground h-7 px-2"
          >
            <X className="w-3 h-3" />
            Цуцлах
          </Button>
        )}
      </div>
    </div>
  );
}
