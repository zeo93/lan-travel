"use client";
import clsx from "clsx";
import { Loader2, X } from "lucide-react";
import { useEffect } from "react";

export const cx = clsx;

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "accent";
  size?: "sm" | "md" | "lg" | "icon";
  loading?: boolean;
};
export function Button({ variant = "primary", size = "md", loading, className, children, disabled, ...p }: BtnProps) {
  return (
    <button
      {...p}
      disabled={disabled || loading}
      className={clsx(
        "inline-flex select-none items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[.97] disabled:pointer-events-none disabled:opacity-50",
        size === "sm" && "h-9 px-3 text-sm",
        size === "md" && "h-11 px-4 text-[15px]",
        size === "lg" && "h-13 px-6 text-base",
        size === "icon" && "h-10 w-10 shrink-0",
        variant === "primary" && "bg-brand text-brandfg shadow-sm hover:brightness-110",
        variant === "accent" && "bg-accent text-white hover:brightness-110",
        variant === "secondary" && "border border-line bg-surface text-fg hover:bg-surface2",
        variant === "ghost" && "text-fg hover:bg-surface2",
        variant === "danger" && "bg-danger text-white hover:brightness-110",
        className,
      )}
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={clsx("rounded-3xl border border-line bg-surface shadow-card", className)} />;
}

export function Chip({ active, onClick, children, className, title }: { active?: boolean; onClick?: () => void; children: React.ReactNode; className?: string; title?: string }) {
  const Tag = onClick ? "button" : "span";
  return (
    <Tag
      onClick={onClick}
      title={title}
      aria-pressed={onClick ? !!active : undefined}
      className={clsx(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition",
        active ? "border-brand bg-brand text-brandfg" : "border-line bg-surface text-fg",
        onClick && !active && "hover:bg-surface2 active:scale-95",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: "neutral" | "ok" | "warn" | "brand" | "danger"; className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
      tone === "neutral" && "bg-surface2 text-muted", tone === "ok" && "bg-ok/15 text-ok", tone === "warn" && "bg-warnsoft text-warn",
      tone === "brand" && "bg-brandsoft text-brand", tone === "danger" && "bg-danger/15 text-danger", className)}>
      {children}
    </span>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-sm text-danger" role="alert">{error}</span> : hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export const inputCls = "h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25";

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton", className)} aria-hidden />;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx("animate-spin text-brand", className)} aria-label="Caricamento" />;
}

export function EmptyState({ icon, title, text, action }: { icon?: React.ReactNode; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line px-6 py-12 text-center">
      {icon && <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brandsoft text-brand">{icon}</div>}
      <h3 className="text-lg font-bold">{title}</h3>
      {text && <p className="max-w-sm text-sm text-muted">{text}</p>}
      {action}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl border border-danger/30 bg-danger/10 p-4 text-sm" role="alert">
      <p>{message}</p>
      {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Riprova</Button>}
    </div>
  );
}

export function Notice({ tone = "warn", children }: { tone?: "warn" | "info"; children: React.ReactNode }) {
  return <div className={clsx("rounded-2xl px-4 py-3 text-sm", tone === "warn" ? "bg-warnsoft text-warn" : "bg-brandsoft text-brand")}>{children}</div>;
}

/** Bottom sheet su mobile, dialog centrato su desktop. */
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: string; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-[90] flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="anim-fade absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className={clsx("anim-sheet relative flex max-h-[88dvh] w-full flex-col rounded-t-[28px] bg-surface shadow-card md:rounded-[28px]", wide ? "md:max-w-2xl" : "md:max-w-lg")}>
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-5">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Chiudi" className="grid h-9 w-9 place-items-center rounded-full bg-surface2 hover:brightness-95"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; disabled?: boolean; title?: string }[]; className?: string }) {
  return (
    <div className={clsx("flex gap-1 rounded-2xl bg-surface2 p-1", className)} role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} disabled={o.disabled} title={o.title} onClick={() => onChange(o.value)}
          className={clsx("flex-1 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition disabled:opacity-40",
            value === o.value ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
