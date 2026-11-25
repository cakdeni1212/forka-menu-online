/** Potongan UI kecil yang dipakai halaman staff (admin/kasir). */

export const inputCls =
  "w-full rounded-xl bg-surface px-3.5 py-2.5 text-sm outline-none ring-1 ring-line transition placeholder:text-ink-3 focus:ring-2 focus:ring-primary disabled:bg-canvas disabled:text-ink-3";

export function Card({ title, subtitle, action, children, className = "", padded = true }: {
  title?: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; padded?: boolean;
}) {
  return (
    <section className={`rounded-[var(--radius-card)] bg-surface ring-1 ring-line ${className}`}>
      {(title || action) && (
        <header className={`flex items-center gap-3 ${padded ? "px-5 pt-5" : "border-b border-line px-5 py-4"}`}>
          <div className="min-w-0">
            {title && <h2 className="text-base font-extrabold tracking-tight">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
          </div>
          {action && <div className="ml-auto flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-3">{hint}</span>}
    </label>
  );
}

export function Button({ variant = "primary", size = "md", className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md";
}) {
  const v = {
    primary: "bg-primary text-white shadow-sm shadow-primary/20 hover:bg-primary-strong",
    secondary: "bg-surface text-ink ring-1 ring-line hover:ring-ink-3",
    ghost: "text-ink-2 hover:bg-canvas hover:text-ink",
    danger: "text-danger hover:bg-danger-soft",
  }[variant];
  const s = size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2.5 text-sm";
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-bold transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 ${v} ${s} ${className}`}
    />
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? "bg-primary" : "bg-line"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="inline-flex gap-0.5 rounded-xl bg-line/60 p-1">
      {options.map(([k, l]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          className={`rounded-lg px-3.5 py-1.5 text-sm font-bold transition ${value === k ? "bg-surface text-ink shadow-sm" : "text-ink-3 hover:text-ink"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "warn" | "danger" | "primary" | "accent"; children: React.ReactNode }) {
  const t = {
    neutral: "bg-canvas text-ink-2 ring-1 ring-line",
    ok: "bg-ok-soft text-ok",
    warn: "bg-warn-soft text-warn",
    danger: "bg-danger-soft text-danger",
    primary: "bg-primary-soft text-primary-strong",
    accent: "bg-accent-soft text-accent",
  }[tone];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${t}`}>{children}</span>;
}

export function Empty({ icon, title, body }: { icon?: React.ReactNode; title: string; body?: string }) {
  return (
    <div className="grid place-items-center px-6 py-12 text-center">
      {icon && <span className="grid h-14 w-14 place-items-center rounded-full bg-canvas text-ink-3 ring-1 ring-line">{icon}</span>}
      <p className="mt-3 font-bold">{title}</p>
      {body && <p className="mt-1 max-w-xs text-sm text-ink-3">{body}</p>}
    </div>
  );
}

/** Tabel sederhana dengan gaya seragam. */
export const th = "px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-ink-3";
export const td = "px-4 py-3";
