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
    const name = incoming.get("name");

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { error: "file шаардлагатай" },
        { status: 400 }
      );
    }
    if (typeof name !== "string" || !name.trim()) {
      return NextResponse.json(
        { error: "name шаардлагатай" },
        { status: 400 }
      );
    }

    const out = new FormData();
    out.append("file", file, "image.jpg");
    out.append("name", name.trim());

    const x1 = incoming.get("x1");
    const y1 = incoming.get("y1");
    const x2 = incoming.get("x2");
    const y2 = incoming.get("y2");
    if (
      typeof x1 === "string" &&
      typeof y1 === "string" &&
      typeof x2 === "string" &&
      typeof y2 === "string"
    ) {
      out.append("x1", x1);
      out.append("y1", y1);
      out.append("x2", x2);
      out.append("y2", y2);
    }

    const res = await fetch(`${coreBase()}/register`, {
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
