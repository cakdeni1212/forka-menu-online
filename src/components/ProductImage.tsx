import Image from "next/image";
import { Coffee } from "lucide-react";

/** Foto produk; kalau belum ada foto tampil ikon di latar netral. */
export function ProductImage({ src, alt, sizes, className = "", priority }: {
  src: string | null; alt: string; sizes: string; className?: string; priority?: boolean;
}) {
  return (
    <div className={`relative overflow-hidden bg-accent-soft ${className}`}>
      {src ? (
        <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        <div className="grid h-full w-full place-items-center text-accent/60"><Coffee size={28} strokeWidth={1.5} /></div>
      )}
    </div>
  );
}
