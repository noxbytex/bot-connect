"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Box, ChevronRight, Circle, Clock, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { ButtonLink, StatusDot } from "@/components/ui";

type Instance = { id: string; name: string; type: "rimuru" | "nazuna"; online: boolean; uptimeSeconds: number };
type Me = { username: string };

const hours = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 60)}min`);

export default function Dashboard() {
  const [me, setMe] = useState<Me | null>(null);
  const [items, setItems] = useState<Instance[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Me>("/me").then((r) => (r.ok ? setMe(r.data) : setError(r.error)));
    api<Instance[]>("/instances").then((r) => r.ok && setItems(r.data));
  }, []);

  const online = items.filter((i) => i.online).length;
  const total = items.reduce((a, i) => a + i.uptimeSeconds, 0);
  const stats = [
    { label: "Bots totais", value: items.length, icon: <Box size={20} className="text-brand" /> },
    { label: "Online", value: online, icon: <Circle size={14} className="fill-ok text-ok" /> },
    { label: "Offline", value: items.length - online, icon: <Circle size={14} className="fill-mute text-mute" /> },
  ];

  return (
    <main className="mx-auto max-w-4xl px-5 py-8">
      <h1 className="text-2xl font-bold text-white">Olá{me ? `, ${me.username}` : ""}!</h1>
      <p className="mt-1 text-sm text-mute">Bem-vindo ao BOT CONNECT.</p>
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>}

      <div className="mt-6 grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-white/10 bg-ink-2 p-4">
            <div className="mb-3 h-5">{s.icon}</div>
            <p className="text-2xl font-bold text-white">{s.value}</p>
            <p className="text-xs text-mute">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-4 rounded-2xl border border-white/10 bg-ink-2 p-4">
        <Clock size={32} className="text-brand" />
        <div>
          <p className="text-xs text-mute">Tempo total de funcionamento</p>
          <p className="text-2xl font-bold text-white">{total ? hours(total) : "0min"}</p>
        </div>
      </div>

      <div className="mb-3 mt-8 flex items-center justify-between">
        <h2 className="font-bold text-white">Seus bots</h2>
        <Link href="/bots" className="rounded-full border border-white/10 px-3 py-1 text-xs hover:bg-white/5">Ver todos</Link>
      </div>
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center">
          <p className="font-semibold text-white">Você ainda não tem bots</p>
          <p className="mx-auto mt-1 max-w-xs text-sm text-mute">Escolha o RIMURU ou a NAZUNA e conecte seu WhatsApp em poucos passos.</p>
          <ButtonLink href="/bots/novo" className="mt-5"><Plus size={16} className="mr-2" /> Adicionar bot</ButtonLink>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((b) => (
            <li key={b.id}>
              <Link href={`/bots/${b.id}`} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-ink-2 p-3 hover:border-brand/50">
                <Image src={`/bots/${b.type}.jpg`} alt="" width={52} height={52} className="size-[52px] rounded-xl object-cover" />
                <div className="flex-1">
                  <p className="font-semibold text-white">{b.name}</p>
                  <p className="flex items-center gap-2 text-xs text-mute"><StatusDot on={b.online} /> {b.online ? `Online · ${hours(b.uptimeSeconds)}` : "Offline"}</p>
                </div>
                <ChevronRight size={18} className="text-mute" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
