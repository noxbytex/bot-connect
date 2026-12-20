"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Lock, Mail, User, type LucideIcon } from "lucide-react";
import { Button, Logo } from "./ui";
import { api } from "@/lib/api";

type Mode = "login" | "cadastro";
type Errors = Record<string, string>;
const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

function Field({ icon: Icon, error, secret, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { icon: LucideIcon; error?: string; secret?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className={`flex h-12 items-center gap-3 rounded-lg border bg-ink-2 px-3.5 focus-within:border-brand ${error ? "border-red-500/60" : "border-white/10"}`}>
        <Icon size={18} className="shrink-0 text-mute" />
        <input {...p} type={secret && !show ? "password" : secret ? "text" : p.type} className="w-full bg-transparent text-sm text-white outline-none placeholder:text-mute" />
        {secret && (
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Ocultar senha" : "Mostrar senha"} className="text-mute hover:text-white">
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </label>
      {error && <p className="mt-1.5 text-xs text-red-400">{error}</p>}
    </div>
  );
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const isLogin = mode === "login";
  const [err, setErr] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const g = (k: string) => String(f.get(k) ?? "");
    const v = { username: g("username"), email: g("email"), password: g("password"), confirm: g("confirm"), terms: g("terms"), remember: g("remember") };
    const errors: Errors = {};
    if (!isLogin && v.username.trim().length < 3) errors.username = "Use pelo menos 3 caracteres.";
    if (!emailOk(v.email)) errors.email = "Informe um e-mail válido.";
    if (v.password.length < 8) errors.password = "A senha precisa ter pelo menos 8 caracteres.";
    if (!isLogin && v.confirm !== v.password) errors.confirm = "As senhas não coincidem.";
    if (!isLogin && !v.terms) errors.terms = "Aceite os termos para continuar.";
    setErr(errors);
    if (Object.keys(errors).length) return;
    setBusy(true);
    const res = await api(isLogin ? "/auth/login" : "/auth/register", { method: "POST", body: JSON.stringify({ ...v, remember: !!v.remember }) });
    setBusy(false);
    if (!res.ok) return setErr({ form: res.error });
    router.push("/dashboard");
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 flex justify-center"><Logo size={44} /></div>
      <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-2xl border border-white/10 bg-ink-2 p-6">
        <div className="mb-2 text-center">
          <h1 className="text-xl font-bold text-white">{isLogin ? "Entrar na sua conta" : "Criar sua conta"}</h1>
          <p className="mt-1 text-sm text-mute">{isLogin ? "Acesse seu painel e gerencie seus bots." : "Comece agora a usar a plataforma."}</p>
        </div>
        {!isLogin && <Field icon={User} name="username" placeholder="Nome de usuário" autoComplete="username" error={err.username} />}
        <Field icon={Mail} name="email" type="email" placeholder="E-mail" autoComplete="email" error={err.email} />
        <Field icon={Lock} name="password" secret placeholder="Senha" autoComplete={isLogin ? "current-password" : "new-password"} error={err.password} />
        {!isLogin && <Field icon={Lock} name="confirm" secret placeholder="Confirmar senha" autoComplete="new-password" error={err.confirm} />}
        {isLogin ? (
          <div className="flex items-center justify-between text-xs">
            <label className="flex items-center gap-2"><input type="checkbox" name="remember" className="accent-brand" /> Manter sessão</label>
            <Link href="/recuperar-senha" className="text-brand hover:underline">Esqueci minha senha?</Link>
          </div>
        ) : (
          <div>
            <label className="flex items-start gap-2 text-xs"><input type="checkbox" name="terms" className="mt-0.5 accent-brand" /> Aceito os termos de uso e a política de privacidade.</label>
            {err.terms && <p className="mt-1.5 text-xs text-red-400">{err.terms}</p>}
          </div>
        )}
        {err.form && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{err.form}</p>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? "Aguarde..." : isLogin ? "Entrar" : "Criar conta"}</Button>
        <p className="pt-1 text-center text-xs text-mute">
          {isLogin ? "Não tem uma conta? " : "Já tem uma conta? "}
          <Link href={isLogin ? "/cadastro" : "/login"} className="text-brand hover:underline">{isLogin ? "Criar conta" : "Entrar"}</Link>
        </p>
      </form>
    </main>
  );
}
