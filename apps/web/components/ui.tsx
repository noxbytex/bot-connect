import Link from "next/link";
export const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

export function Logo({ size = 28, text = true }: { size?: number; text?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-bold tracking-tight text-white">
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
        <path d="M5 4h13a6 6 0 0 1 3.4 10.9A6.5 6.5 0 0 1 19 27H5z" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
        <path d="M5 15h13M26 9v14" stroke="#3B82F6" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {text && <span style={{ fontSize: size * 0.58 }}>BOT CONNECT</span>}
    </span>
  );
}

const base = "inline-flex h-11 items-center justify-center rounded-lg px-5 text-sm font-semibold transition-colors disabled:opacity-60";
const variants = { primary: "bg-brand text-white hover:bg-blue-500", ghost: "border border-white/10 text-white hover:bg-white/5" };
export function ButtonLink({ href, variant = "primary", className, children }: { href: string; variant?: keyof typeof variants; className?: string; children: React.ReactNode }) {
  return <Link href={href} className={cx(base, variants[variant], className)}>{children}</Link>;
}
export function Button({ variant = "primary", className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return <button {...p} className={cx(base, variants[variant], className)} />;
}

export function StatusDot({ on }: { on: boolean }) {
  return <span className={cx("inline-block size-2 rounded-full", on ? "bg-ok" : "bg-mute")} />;
}
