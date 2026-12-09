"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

/** Bottom sheet ala aplikasi mobile: muncul dari bawah, tutup dengan tap latar / tombol X / Esc. */
export function Sheet({
  open, onClose, title, children, footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center">
      <div className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="relative flex max-h-[92dvh] w-full max-w-md animate-sheet-up flex-col overflow-hidden rounded-t-[1.75rem] bg-surface shadow-2xl"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line" />
        {title !== undefined && (
          <div className="flex shrink-0 items-center justify-between px-5 pb-2 pt-3">
            <h2 className="text-lg font-bold tracking-tight">{title}</h2>
            <IconButton label="Tutup" onClick={onClose}><X size={18} /></IconButton>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer && <div className="shrink-0 border-t border-line bg-surface px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">{footer}</div>}
      </div>
    </div>
  );
}

export function IconButton({ label, onClick, children, className = "" }: {
  label: string; onClick?: () => void; children: React.ReactNode; className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`grid h-9 w-9 place-items-center rounded-full bg-canvas text-ink-2 transition hover:bg-line active:scale-95 ${className}`}
    >
      {children}
    </button>
  );
}

/** Tombol − angka + yang dipakai di kartu produk & keranjang. */
export function Stepper({ value, onChange, size = "md" }: { value: number; onChange: (n: number) => void; size?: "sm" | "md" }) {
  const s = size === "sm" ? "h-7 w-7 text-base" : "h-9 w-9 text-lg";
  return (
    <div className="inline-flex items-center gap-1 rounded-full bg-canvas p-0.5 ring-1 ring-line">
      <button type="button" aria-label="Kurangi" onClick={() => onChange(value - 1)} className={`${s} grid place-items-center rounded-full font-semibold text-ink-2 transition active:scale-90`}>−</button>
      <span key={value} className="tabular min-w-5 animate-pop text-center text-sm font-bold">{value}</span>
      <button type="button" aria-label="Tambah" onClick={() => onChange(value + 1)} className={`${s} grid place-items-center rounded-full bg-primary font-semibold text-white transition active:scale-90`}>+</button>
    </div>
  );
}
