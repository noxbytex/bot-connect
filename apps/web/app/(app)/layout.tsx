import Link from "next/link";
import { Bell, Bot, LayoutDashboard, Plus, Settings } from "lucide-react";
import { Logo } from "@/components/ui";

const nav = [
  { href: "/dashboard", label: "Dashboard", short: "Início", icon: LayoutDashboard },
  { href: "/bots", label: "Meus bots", short: "Bots", icon: Bot },
  { href: "/bots/novo", label: "Adicionar bot", short: "Adicionar", icon: Plus },
  { href: "/notificacoes", label: "Notificações", short: "Alertas", icon: Bell },
  { href: "/configuracoes", label: "Configurações", short: "Conta", icon: Settings },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:flex">
      <aside className="hidden w-60 shrink-0 border-r border-white/10 bg-ink-2 p-4 lg:block">
        <div className="mb-8 px-2 pt-2"><Logo size={26} /></div>
        <nav className="space-y-1">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-soft transition-colors hover:bg-white/5 hover:text-white">
              <Icon size={18} /> {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="flex-1 pb-20 lg:pb-0">{children}</div>
      <nav className="fixed inset-x-0 bottom-0 flex border-t border-white/10 bg-ink-2 lg:hidden">
        {nav.map(({ href, short, icon: Icon }) => (
          <Link key={href} href={href} className="flex flex-1 flex-col items-center gap-1 py-3 text-[11px] text-mute hover:text-white">
            <Icon size={20} /> {short}
          </Link>
        ))}
      </nav>
    </div>
  );
}
