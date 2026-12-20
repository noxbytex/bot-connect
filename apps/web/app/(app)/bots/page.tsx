"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronRight, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { BOTS, statusLabel, type BotType } from "@/lib/bots";
import { ButtonLink, StatusDot } from "@/components/ui";

type Instance = { id: string; name: string; type: BotType; online: boolean; status: string };

export default function MyBots() {
  const [items, setItems] = useState<Instance[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Instance[]>("/instances").then((r) => (r.ok ? setItems(r.data) : setError(r.error)));
  }, []);

  return (
    <main className="mx-auto max-w-4xl px-5 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Meus bots</h1>
        <ButtonLink href="/bots/novo" className="h-10"><Plus size={16} className="mr-1.5" /> Adicionar</ButtonLink>
      </div>
      {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>}
      {items && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center">
          <p className="font-semibold text-white">Nenhum bot cadastrado</p>
          <p className="mx-auto mt-1 max-w-xs text-sm text-mute">Escolha o RIMURU ou a NAZUNA para começar.</p>
        </div>
      )}
      <ul className="space-y-3">
        {items?.map((b) => (
          <li key={b.id}>
            <Link href={`/bots/${b.id}`} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-ink-2 p-3 hover:border-brand/50">
              <Image src={BOTS[b.type].img} alt="" width={52} height={52} className="size-[52px] rounded-xl object-cover" />
              <div className="flex-1">
                <p className="font-semibold text-white">{b.name}</p>
                <p className="flex items-center gap-2 text-xs text-mute"><StatusDot on={b.online} /> {BOTS[b.type].name} · {b.online ? "Online" : statusLabel(b.status)}</p>
              </div>
              <ChevronRight size={18} className="text-mute" />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
