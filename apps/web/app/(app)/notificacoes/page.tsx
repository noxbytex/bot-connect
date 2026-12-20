"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Notice = { id: string; kind: string; title: string; body: string | null; created_at: string };

export default function Notifications() {
  const [items, setItems] = useState<Notice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Notice[]>("/notifications").then((r) => (r.ok ? setItems(r.data) : setError(r.error)));
  }, []);

  return (
    <main className="mx-auto max-w-xl px-5 py-8">
      <h1 className="mb-6 text-2xl font-bold text-white">Notificações</h1>
      {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>}
      {items && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center">
          <p className="font-semibold text-white">Nenhuma notificação</p>
          <p className="mx-auto mt-1 max-w-xs text-sm text-mute">Avisos de desconexão, reinicialização e autenticação dos seus bots aparecerão aqui.</p>
        </div>
      )}
      <ul className="space-y-3">
        {items?.map((n) => (
          <li key={n.id} className="rounded-2xl border border-white/10 bg-ink-2 p-4">
            <p className="font-semibold text-white">{n.title}</p>
            {n.body && <p className="mt-1 text-sm text-mute">{n.body}</p>}
            <p className="mt-2 text-xs text-mute">{new Date(n.created_at).toLocaleString("pt-BR")}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
