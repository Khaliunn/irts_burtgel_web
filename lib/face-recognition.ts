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

export interface RecognitionResult {
  face: RecognizedFace;
  student: Student | null;
  /** Нийцтэй байдлын хувь харуулахад: `1 - confidence` (face-api-тай ижил томьёо). */
  distance: number;
  label: string;
}

interface CoreFaceRow {
  bbox: [number, number, number, number];
  identity: string;
  confidence: number;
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
export async function recognizeAttendance(
  imageBlob: Blob,
  classStudents: Student[]
): Promise<RecognitionResult[]> {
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

  return rows.map((row) => {
    const bbox = bboxFromCore(row.bbox);
    const id = row.identity?.trim() ?? "";
    const known = id && id !== "Unknown" && byId.has(id);
    const student = known ? byId.get(id)! : null;
    const confidence = Number(row.confidence) || 0;
    const distance = 1 - confidence;

    return {
      face: { bbox, confidence },
      student,
      distance,
      label: student ? student.name : "Танигдаагүй",
    };
  });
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
