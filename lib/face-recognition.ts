import type { Student } from "./storage";

const FACE_API = "/api/face";

/** Bounding box in image pixel coordinates (same as face_recognition_core bbox). */
export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RecognizedFace {
  bbox: FaceBox;
  /** ArcFace similarity for the assigned identity (0–1). */
  confidence: number;
}

export interface TopKCandidate {
  name: string;
  score: number;
  above_threshold: boolean;
}

export interface RecognitionResult {
  face: RecognizedFace;
  student: Student | null;
  /** Нийцтэй байдлын хувь харуулахад: `1 - confidence` (face-api-тай ижил томьёо). */
  distance: number;
  label: string;
  /** Серверийн top-k (identity нь ихэвчлэн сурагчийн id). */
  topK?: TopKCandidate[];
}

interface CoreFaceRow {
  bbox: [number, number, number, number];
  identity: string;
  confidence: number;
  top_k?: TopKCandidate[];
}

interface CoreRecognizeResponse {
  results?: CoreFaceRow[];
  threshold?: number;
  count?: number;
  detail?: string;
  error?: string;
}

function bboxFromCore(b: [number, number, number, number]): FaceBox {
  const [x1, y1, x2, y2] = b;
  return {
    x: x1,
    y: y1,
    width: Math.max(0, x2 - x1),
    height: Math.max(0, y2 - y1),
  };
}

export async function checkFaceCoreHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${FACE_API}/health`, { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Зургийг face_recognition_core (FastAPI) руу илгээж, сурагчдаар тааруулна.
 * Сервер дээрх итгэл үнэмшил нь сурагчийн Firebase id-аар бүртгэгдсэн embedding-тэй харьцуулна.
 */
/** Selfie баталгаажуулахад хамгийн багадаа шаардлагатай ижил төстэй байдал (0–1). */
export const MIN_SELFIE_CONFIDENCE = 0.48;

/**
 * Нэг оюутны selfie зураг тухайн оюутан мөн эсэхийг шалгана (нүүр нь зураг дээр ганц байх ёстой).
 */
export async function verifySelfieMatchesStudent(
  imageBlob: Blob,
  student: Student,
  minConfidence = MIN_SELFIE_CONFIDENCE
): Promise<
  | { ok: true; confidence: number }
  | { ok: false; reason: string }
> {
  const { results } = await recognizeAttendance(imageBlob, [student]);

  if (results.length === 0) {
    return { ok: false, reason: "Зургаас нүүр олдсонгүй. Гэрэл, өнцгийг шалгана уу." };
  }
  if (results.length > 1) {
    return {
      ok: false,
      reason: "Зураг дээр нэг л нүүр харагдах ёстой. Дахин оролдоно уу.",
    };
  }

  const r = results[0];
  if (!r.student || r.student.id !== student.id) {
    return {
      ok: false,
      reason: "Нүүр тань танигдаагүй эсвэл бүртгэлд таарахгүй байна. Багшид холбогдоно уу.",
    };
  }

  if (r.face.confidence < minConfidence) {
    return {
      ok: false,
      reason: `Таних итгэл үнэмшил хангалтгүй (${Math.round(r.face.confidence * 100)}%). Дахин тод зураг аваарай.`,
    };
  }

  return { ok: true, confidence: r.face.confidence };
}

export async function recognizeAttendance(
  imageBlob: Blob,
  classStudents: Student[]
): Promise<{
  results: RecognitionResult[];
  threshold?: number;
}> {
  const fd = new FormData();
  fd.append("file", imageBlob, "capture.jpg");

  const res = await fetch(`${FACE_API}/recognize`, {
    method: "POST",
    body: fd,
  });

  const data = (await res.json()) as CoreRecognizeResponse;
  if (!res.ok) {
    const detail = data.detail;
    const detailStr = Array.isArray(detail)
      ? detail.map((d) => String(d)).join("; ")
      : typeof detail === "string"
        ? detail
        : "";
    const msg =
      detailStr || data.error || `recognize алдаа (${res.status})`;
    throw new Error(msg);
  }

  const rows = data.results ?? [];
  const byId = new Map(classStudents.map((s) => [s.id, s]));
  const byName = new Map(
    classStudents.map((s) => [s.name.trim().toLowerCase(), s])
  );

  const results = rows.map((row) => {
    const bbox = bboxFromCore(row.bbox);
    const id = row.identity?.trim() ?? "";
    const normalized = id.toLowerCase();
    const matched =
      id && id !== "Unknown"
        ? byId.get(id) ?? byName.get(normalized) ?? null
        : null;
    const student = matched ?? null;
    const confidence = Number(row.confidence) || 0;
    const distance = 1 - confidence;

    return {
      face: { bbox, confidence },
      student,
      distance,
      label: student
        ? student.name
        : id && id !== "Unknown"
          ? id
          : "Танигдаагүй",
      topK: row.top_k,
    };
  });

  return {
    results,
    threshold:
      typeof data.threshold === "number" ? data.threshold : undefined,
  };
}

/**
 * RL threshold агентэд сургах зориулалттай санал хүсэлт (face_recognition_core /feedback).
 */
export async function sendFaceRLFeedback(
  correct: boolean,
  confidence: number
): Promise<{ threshold?: number } | null> {
  try {
    const res = await fetch(`${FACE_API}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ correct, confidence }),
    });
    if (!res.ok) return null;
    return (await res.json()) as { threshold?: number };
  } catch {
    return null;
  }
}

export async function registerFaceForStudent(
  imageBlob: Blob,
  studentId: string,
  bbox?: [number, number, number, number]
): Promise<void> {
  const fd = new FormData();
  fd.append("file", imageBlob, "face.jpg");
  fd.append("name", studentId);
  if (bbox) {
    fd.append("x1", String(bbox[0]));
    fd.append("y1", String(bbox[1]));
    fd.append("x2", String(bbox[2]));
    fd.append("y2", String(bbox[3]));
  }

  const res = await fetch(`${FACE_API}/register`, {
    method: "POST",
    body: fd,
  });

  const data = (await res.json().catch(() => ({}))) as {
    detail?: string | unknown[];
    message?: string;
  };
  if (!res.ok) {
    const detail = data.detail;
    const detailStr = Array.isArray(detail)
      ? detail.map((d) => String(d)).join("; ")
      : typeof detail === "string"
        ? detail
        : "";
    const msg = detailStr || `Бүртгэл амжилтгүй (${res.status})`;
    throw new Error(msg);
  }
}

export async function deleteFaceIdentity(studentId: string): Promise<void> {
  const res = await fetch(
    `${FACE_API}/identity/${encodeURIComponent(studentId)}`,
    { method: "DELETE" }
  );
  if (!res.ok && res.status !== 404) {
    const data = await res.json().catch(() => ({})) as { detail?: string };
    const msg =
      typeof data.detail === "string" ? data.detail : `Устгах алдаа (${res.status})`;
    throw new Error(msg);
  }
}

/**
 * Танигдаагүй нүүр эсвэл бүлгийн зурагнаас crop хийх (bbox нь зургийн натурал хэмжээнд).
 */
export async function cropFace(
  source: HTMLCanvasElement | HTMLImageElement,
  bbox: FaceBox,
  padding = 40
): Promise<Blob> {
  const natW =
    source instanceof HTMLImageElement
      ? source.naturalWidth
      : source.width;
  const natH =
    source instanceof HTMLImageElement
      ? source.naturalHeight
      : source.height;

  const x = Math.max(0, bbox.x - padding);
  const y = Math.max(0, bbox.y - padding);
  const w = Math.min(bbox.width + padding * 2, natW - x);
  const h = Math.min(bbox.height + padding * 2, natH - y);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(source, x, y, w, h, 0, 0, w, h);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Crop амжилтгүй"));
      },
      "image/jpeg",
      0.9
    );
  });
}
