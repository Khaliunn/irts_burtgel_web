import { FaceRecognizer } from "@/components/face-recognizer";

export const metadata = {
  title: "Царай таних — AI",
  description: "Зураг оруулан царайгаа таниулах хуудас",
};

export default function RecognizerPage() {
  return (
    <div className="space-y-8">
      <header>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Туршилт
        </p>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          Царай таних
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Зураг оруулж таних үр дүнг шууд харна. Танигдаагүй хүмүүсийг бүртгэж,
          сургах боломжтой.
        </p>
      </header>
      <div className="flex justify-center">
        <FaceRecognizer />
      </div>
    </div>
  );
}
