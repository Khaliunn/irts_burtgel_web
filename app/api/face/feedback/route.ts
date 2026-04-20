import { NextResponse } from "next/server";

function coreBase(): string {
  return (
    process.env.FACE_CORE_URL?.trim() ||
    "https://tuvshinjarga1-face-recognition.hf.space"
  );
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "JSON body шаардлагатай" }, { status: 400 });
    }

    const res = await fetch(`${coreBase()}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(data, { status: res.status });
    }
    return NextResponse.json(data);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
