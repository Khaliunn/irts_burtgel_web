import { NextResponse } from "next/server";

function coreBase(): string {
  return (
    process.env.FACE_CORE_URL?.trim() ||
    "https://tuvshinjarga1-face-recognition.hf.space"
  );
}

export async function GET() {
  try {
    const res = await fetch(`${coreBase()}/health`, {
      cache: "no-store",
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, ...body, status: res.status },
        { status: 502 }
      );
    }
    return NextResponse.json({ ok: true, ...body });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json(
      { ok: false, error: message },
      { status: 503 }
    );
  }
}
