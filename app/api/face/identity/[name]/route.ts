import { NextResponse } from "next/server";

function coreBase(): string {
  return (
    process.env.FACE_CORE_URL?.trim() ||
    "https://tuvshinjarga1-face-recognition.hf.space"
  );
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const decoded = decodeURIComponent(name);
    const res = await fetch(
      `${coreBase()}/identity/${encodeURIComponent(decoded)}`,
      { method: "DELETE" }
    );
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
