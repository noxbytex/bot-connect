import Image from "next/image";
import { ArrowRight, Cloud, ShieldCheck, Smartphone, Zap } from "lucide-react";
import { ButtonLink, Logo } from "@/components/ui";

const bots = [
  { id: "rimuru", name: "RIMURU", img: "/bots/rimuru.jpg" },
  { id: "nazuna", name: "NAZUNA", img: "/bots/nazuna.jpg" },
];
const perks = [
  { icon: Zap, title: "Conexão estável", text: "Reconexão automática quando a sessão cair." },
  { icon: ShieldCheck, title: "Segurança avançada", text: "Sessões isoladas e criptografadas por usuário." },
  { icon: Cloud, title: "Hospedagem na nuvem", text: "Seu bot roda em servidor, sem Termux." },
  { icon: Smartphone, title: "Acesso mobile", text: "Site, PWA e aplicativo Android." },
];

export default function Home() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <ButtonLink href="/login" variant="ghost" className="h-10">Entrar</ButtonLink>
          <ButtonLink href="/cadastro" className="h-10">Criar conta</ButtonLink>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-5">
        <section className="py-14 sm:py-24">
          <h1 className="text-5xl font-extrabold tracking-tight text-white sm:text-7xl">BOT <span className="text-brand">CONNECT</span></h1>
          <p className="mt-5 max-w-lg text-2xl font-medium leading-snug text-white sm:text-3xl">Seus bots. Sua conexão. Sempre disponíveis.</p>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-mute">Hospede, conecte e gerencie seus bots de WhatsApp de forma simples e segura, sem instalar nada no celular.</p>
          <div className="mt-8 flex gap-3">
            <ButtonLink href="/cadastro">Criar conta</ButtonLink>
            <ButtonLink href="/login" variant="ghost">Entrar</ButtonLink>
          </div>
        </section>

        <section id="bots" className="pb-14">
          <h2 className="mb-5 text-lg font-bold text-white">Bots disponíveis</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {bots.map((b) => (
              <a key={b.id} href="/cadastro" className="group flex items-center gap-4 rounded-2xl border border-white/10 bg-ink-2 p-4 transition-colors hover:border-brand/50">
                <Image src={b.img} alt="" width={72} height={72} className="size-[72px] rounded-xl object-cover" />
                <div className="flex-1">
                  <p className="font-bold text-white">{b.name}</p>
                  <p className="text-sm text-mute">Bot multifuncional</p>
                </div>
                <ArrowRight size={18} className="text-mute transition-colors group-hover:text-brand" />
              </a>
            ))}
          </div>
        </section>

        <section className="pb-20">
          <h2 className="mb-5 text-lg font-bold text-white">Por que usar o BOT CONNECT?</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {perks.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl border border-white/10 bg-ink-2 p-4">
                <Icon size={22} className="mb-3 text-brand" />
                <p className="text-sm font-semibold text-white">{title}</p>
                <p className="mt-1 text-xs leading-relaxed text-mute">{text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
