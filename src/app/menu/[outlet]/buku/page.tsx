import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, BookOpen } from "lucide-react";
import { BUKU_MENU, BUKU_W, BUKU_H } from "@/lib/bukuMenu";

export const metadata = { title: "Buku menu · Forka Coffe & Space" };

export default async function BukuMenuPage({ params, searchParams }: {
  params: Promise<{ outlet: string }>;
  searchParams: Promise<{ meja?: string }>;
}) {
  const { outlet } = await params;
  const { meja } = await searchParams;
  const back = `/menu/${outlet}${meja ? `?meja=${encodeURIComponent(meja)}` : ""}`;

  return (
    <main className="min-h-dvh bg-[#111]">
      <header className="sticky top-0 z-10 bg-[#111]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <Link href={back} className="flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-white/20">
            <ArrowLeft size={16} /> Menu
          </Link>
          <p className="flex items-center gap-1.5 text-sm font-bold text-white/80"><BookOpen size={16} />Buku menu</p>
          <span className="ml-auto text-xs text-white/40">{BUKU_MENU.length} halaman</span>
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-3 px-3 pb-28 pt-1">
        {BUKU_MENU.map((src, i) => (
          <Image
            key={src}
            src={src}
            alt={`Buku menu halaman ${i + 1}`}
            width={BUKU_W}
            height={BUKU_H}
            sizes="(max-width: 672px) 100vw, 672px"
            priority={i === 0}
            className="h-auto w-full rounded-2xl"
          />
        ))}
      </div>

      {meja && (
        <div className="fixed inset-x-0 bottom-0 mx-auto max-w-2xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Link href={back} className="flex items-center justify-center rounded-2xl bg-primary py-4 font-bold text-white shadow-xl transition active:scale-[0.98]">
            Pesan sekarang
          </Link>
        </div>
      )}
    </main>
  );
}
