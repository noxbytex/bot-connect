"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Check } from "lucide-react";
import { api } from "@/lib/api";
import { BOTS, type BotType } from "@/lib/bots";
import { Button, cx } from "@/components/ui";

export default function NewBot() {
  const router = useRouter();
  const [type, setType] = useState<BotType>("rimuru");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 3) return setError("Dê um nome com pelo menos 3 caracteres.");
    setBusy(true);
    setError(null);
    const r = await api<{ id: string }>("/instances", { method: "POST", body: JSON.stringify({ name: name.trim(), type }) });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.push(`/bots/${r.data.id}`);
  }

  return (
    <main className="mx-auto max-w-xl px-5 py-8">
      <h1 className="text-2xl font-bold text-white">Adicionar bot</h1>
      <p className="mt-1 text-sm text-mute">Escolha qual bot deseja hospedar.</p>
      <form onSubmit={submit} className="mt-6 space-y-5">
        <div className="space-y-3">
          {(Object.keys(BOTS) as BotType[]).map((t) => (
            <button key={t} type="button" onClick={() => setType(t)} aria-pressed={type === t}
              className={cx("flex w-full items-center gap-4 rounded-2xl border p-3 text-left transition-colors", type === t ? "border-brand bg-brand/10" : "border-white/10 bg-ink-2 hover:border-white/25")}>
              <Image src={BOTS[t].img} alt="" width={52} height={52} className="size-[52px] rounded-xl object-cover" />
              <div className="flex-1">
                <p className="font-semibold text-white">{BOTS[t].name}</p>
                <p className="text-xs text-mute">Bot multifuncional</p>
              </div>
              {type === t && <Check size={18} className="text-brand" />}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="name" className="mb-1.5 block text-sm text-white">Nome da instância</label>
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Ex.: Meu bot principal"
            className="h-12 w-full rounded-lg border border-white/10 bg-ink-2 px-3.5 text-sm text-white outline-none placeholder:text-mute focus:border-brand" />
        </div>
        {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? "Criando..." : "Criar instância"}</Button>
      </form>
    </main>
  );
}
