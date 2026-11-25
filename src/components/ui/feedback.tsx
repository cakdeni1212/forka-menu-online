"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, AlertCircle, Info } from "lucide-react";

/**
 * Pengganti alert()/confirm() bawaan browser.
 *   toast("Tersimpan")            toast("Gagal", "error")
 *   if (await confirmDialog({ title: "Hapus menu?" })) ...
 * <Feedback /> dipasang sekali di layout.
 */
type ToastKind = "success" | "error" | "info";
type ToastItem = { id: number; text: string; kind: ToastKind };
type ConfirmOpts = { title: string; body?: string; confirmText?: string; danger?: boolean };
type ConfirmState = ConfirmOpts & { resolve: (ok: boolean) => void };

let pushToast: ((t: ToastItem) => void) | null = null;
let openConfirm: ((c: ConfirmState) => void) | null = null;
let seq = 0;

export function toast(text: string, kind: ToastKind = "success") {
  pushToast?.({ id: ++seq, text, kind });
}

export function confirmDialog(opts: ConfirmOpts): Promise<boolean> {
  return new Promise((resolve) => {
    if (!openConfirm) return resolve(window.confirm(opts.title));
    openConfirm({ ...opts, resolve });
  });
}

export function Feedback() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

  useEffect(() => {
    pushToast = (t) => {
      setToasts((list) => [...list.slice(-2), t]);
      setTimeout(() => setToasts((list) => list.filter((x) => x.id !== t.id)), 3200);
    };
    openConfirm = setConfirm;
    return () => {
      pushToast = null;
      openConfirm = null;
    };
  }, []);

  useEffect(() => {
    if (!confirm) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(false);
      if (e.key === "Enter") close(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function close(ok: boolean) {
    confirm?.resolve(ok);
    setConfirm(null);
  }

  const Icon = { success: CheckCircle2, error: AlertCircle, info: Info };
  const tone = { success: "text-primary", error: "text-danger", info: "text-ink-2" };

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 top-4 z-[70] flex flex-col items-center gap-2 px-4 print:hidden">
        {toasts.map((t) => {
          const I = Icon[t.kind];
          return (
            <div key={t.id} role="status" className="flex max-w-sm animate-rise items-center gap-2.5 rounded-2xl bg-surface px-4 py-3 text-sm font-semibold shadow-xl shadow-ink/10 ring-1 ring-line">
              <I size={18} className={`shrink-0 ${tone[t.kind]}`} />
              {t.text}
            </div>
          );
        })}
      </div>

      {confirm && (
        <div className="fixed inset-0 z-[60] grid place-items-center p-6 print:hidden">
          <div className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-[2px]" onClick={() => close(false)} />
          <div role="alertdialog" aria-modal="true" className="relative w-full max-w-sm animate-rise rounded-[1.5rem] bg-surface p-6 shadow-2xl">
            <p className="text-lg font-extrabold tracking-tight">{confirm.title}</p>
            {confirm.body && <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{confirm.body}</p>}
            <div className="mt-6 flex gap-2">
              <button onClick={() => close(false)} className="flex-1 rounded-xl py-3 text-sm font-bold text-ink-2 ring-1 ring-line hover:bg-canvas">Batal</button>
              <button
                autoFocus
                onClick={() => close(true)}
                className={`flex-1 rounded-xl py-3 text-sm font-bold text-white transition active:scale-[0.98] ${confirm.danger ? "bg-danger" : "bg-primary"}`}
              >
                {confirm.confirmText ?? "Ya, lanjut"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
