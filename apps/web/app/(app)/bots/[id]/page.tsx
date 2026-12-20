"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import { Info } from "lucide-react";
import { api } from "@/lib/api";
import { BOTS, statusLabel, type BotType } from "@/lib/bots";
import { Button, StatusDot } from "@/components/ui";

type Instance = { id: string; name: string; type: BotType; status: string; online: boolean; created_at: string };

export default function BotPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [bot, setBot] = useState<Instance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    api<Instance>(`/instances/${id}`).then((r) => (r.ok ? setBot(r.data) : setError(r.error)));
  }, [id]);

  async function remove() {
    const r = await api(`/instances/${id}`, { method: "DELETE" });
    if (!r.ok) return setError(r.error);
    router.push("/bots");
  }

  return (
    <main className="mx-auto max-w-xl px-5 py-8">
      {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
      {bot && (
        <>
          <div className="flex items-center gap-4">
            <Image src={BOTS[bot.type].img} alt="" width={72} height={72} className="size-[72px] rounded-2xl object-cover" />
            <div>
              <h1 className="text-xl font-bold text-white">{bot.name}</h1>
              <p className="flex items-center gap-2 text-sm text-mute"><StatusDot on={bot.online} /> {BOTS[bot.type].name} · {bot.online ? "Online" : statusLabel(bot.status)}</p>
            </div>
          </div>
          <div className="mt-6 flex gap-3 rounded-2xl border border-white/10 bg-ink-2 p-4 text-sm leading-relaxed text-soft">
            <Info size={18} className="mt-0.5 shrink-0 text-brand" />
            <p>Esta instância já está registrada na sua conta. A conexão com o WhatsApp (QR Code ou código de vinculação) e os controles de iniciar, parar e reiniciar serão liberados quando os servidores dos bots estiverem prontos.</p>
          </div>
          <div className="mt-8 border-t border-white/10 pt-6">
            {confirming ? (
              <div className="flex items-center gap-3">
                <Button variant="ghost" onClick={() => setConfirming(false)}>Cancelar</Button>
                <Button onClick={remove} className="bg-red-600 hover:bg-red-500">Confirmar exclusão</Button>
              </div>
            ) : (
              <Button variant="ghost" onClick={() => setConfirming(true)}>Excluir instância</Button>
            )}
          </div>
        </>
      )}
    </main>
  );
}
