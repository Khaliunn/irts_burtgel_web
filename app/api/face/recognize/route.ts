import { NextResponse } from "next/server";

function coreBase(): string {
  return (
    process.env.FACE_CORE_URL?.trim() ||
    "https://tuvshinjarga1-face-recognition.hf.space"
  );
}

export async function POST(req: Request) {
  try {
    const incoming = await req.formData();
    const file = incoming.get("file");
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { error: "file шаардлагатай" },
        { status: 400 }
      );
    }

    const out = new FormData();
    out.append("file", file, "image.jpg");

    const res = await fetch(`${coreBase()}/recognize`, {
      method: "POST",
      body: out,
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
