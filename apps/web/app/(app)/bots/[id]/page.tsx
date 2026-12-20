"use client";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import { Copy, Loader2, Play, RefreshCw, Square, Unplug } from "lucide-react";
import { api } from "@/lib/api";
import { BOTS, statusLabel, type BotType } from "@/lib/bots";
import { Button, StatusDot, cx } from "@/components/ui";

type Bot = { id: string; name: string; type: BotType; status: string };
type Conn = {
  state: string; online: boolean; qr?: string; code?: string; error?: string;
  uptimeSeconds: number; memoryMb: number | null; restarts: number; phoneMasked: string | null; hasSession: boolean;
};
type Cfg = { botName: string; prefix: string; hasApiKey: boolean };

const fmtUp = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}min` : s >= 60 ? `${Math.floor(s / 60)}min` : "menos de 1min");
const card = "rounded-2xl border border-white/10 bg-ink-2 p-5";
const input = "h-11 w-full rounded-lg border border-white/10 bg-ink px-3.5 text-sm text-white outline-none placeholder:text-mute focus:border-brand";

function Settings({ id, online }: { id: string; online: boolean }) {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [name, setName] = useState("");
  const [prefix, setPrefix] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api<Cfg>(`/instances/${id}/settings`).then((r) => {
      if (!r.ok) return;
      setCfg(r.data); setName(r.data.botName); setPrefix(r.data.prefix);
    });
  }, [id]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await api<{ restartRequired: boolean }>(`/instances/${id}/settings`, { method: "PUT", body: JSON.stringify({ botName: name, prefix, apiKey: apiKey || undefined }) });
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setApiKey("");
    setCfg((c) => (c ? { ...c, hasApiKey: c.hasApiKey || !!apiKey } : c));
    setMsg({ ok: true, text: r.data.restartRequired || online ? "Salvo. Reinicie o bot para aplicar." : "Salvo." });
  }

  if (!cfg) return null;
  return (
    <form onSubmit={save} className={cx(card, "mt-4 space-y-3")}>
      <h2 className="font-semibold text-white">Configurações</h2>
      <div><label className="mb-1 block text-xs text-mute">Nome do bot</label><input className={input} value={name} onChange={(e) => setName(e.target.value)} maxLength={30} /></div>
      <div><label className="mb-1 block text-xs text-mute">Prefixo dos comandos (1 caractere)</label><input className={input} value={prefix} onChange={(e) => setPrefix(e.target.value)} maxLength={1} /></div>
      <div>
        <label className="mb-1 block text-xs text-mute">Chave da API (vexapi.com.br)</label>
        <input className={input} type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={cfg.hasApiKey ? "Chave salva. Preencha só para trocar." : "Cole a sua chave"} />
      </div>
      {msg && <p role="status" className={cx("text-xs", msg.ok ? "text-ok" : "text-red-300")}>{msg.text}</p>}
      <Button type="submit">Salvar</Button>
    </form>
  );
}

export default function BotPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [bot, setBot] = useState<Bot | null>(null);
  const [conn, setConn] = useState<Conn | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"qr" | "code">("qr");
  const [phone, setPhone] = useState("");
  const [logs, setLogs] = useState<string[] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);

  const refresh = useCallback(async () => {
    const r = await api<Conn>(`/instances/${id}/connection`);
    if (r.ok) setConn(r.data);
  }, [id]);

  useEffect(() => {
    api<Bot>(`/instances/${id}`).then((r) => (r.ok ? setBot(r.data) : setError(r.error)));
    refresh();
    const t = setInterval(refresh, 2500);
    return () => clearInterval(t);
  }, [id, refresh]);

  async function act(path: string, body?: object) {
    setBusy(true); setError(null);
    const r = await api(`/instances/${id}${path}`, { method: "POST", body: body ? JSON.stringify(body) : undefined });
    setBusy(false);
    if (!r.ok) setError(r.error);
    await refresh();
  }
  async function loadLogs() {
    const r = await api<{ lines: string[] }>(`/instances/${id}/logs`);
    if (r.ok) setLogs(r.data.lines);
  }
  async function remove() {
    const r = await api(`/instances/${id}`, { method: "DELETE" });
    if (!r.ok) return setError(r.error);
    router.push("/bots");
  }
  async function copyCode(code: string) {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* sem permissao */ }
  }

  const s = conn?.state ?? "stopped";
  const connected = s === "connected";
  const waiting = s === "awaiting_qr" || s === "awaiting_code";
  const working = s === "starting" || s === "reconnecting";
  const idle = !connected && !waiting && !working;

  return (
    <main className="mx-auto max-w-xl px-5 py-8">
      {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
      {bot && (
        <>
          <div className="flex items-center gap-4">
            <Image src={BOTS[bot.type].img} alt="" width={72} height={72} className="size-[72px] rounded-2xl object-cover" />
            <div>
              <h1 className="text-xl font-bold text-white">{bot.name}</h1>
              <p className="flex items-center gap-2 text-sm text-mute"><StatusDot on={connected} /> {BOTS[bot.type].name} · {statusLabel(s)}</p>
            </div>
          </div>

          {conn?.error && idle && <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{conn.error}</p>}

          {connected && conn && (
            <div className={cx(card, "mt-6")}>
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div><dt className="text-xs text-mute">Número</dt><dd className="text-white">{conn.phoneMasked ?? "-"}</dd></div>
                <div><dt className="text-xs text-mute">Tempo online</dt><dd className="text-white">{fmtUp(conn.uptimeSeconds)}</dd></div>
                <div><dt className="text-xs text-mute">Memória</dt><dd className="text-white">{conn.memoryMb !== null ? `${conn.memoryMb} MB` : "-"}</dd></div>
                <div><dt className="text-xs text-mute">Reinícios automáticos</dt><dd className="text-white">{conn.restarts}</dd></div>
              </dl>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button variant="ghost" disabled={busy} onClick={() => act("/stop")}><Square size={16} className="mr-2" /> Parar</Button>
                <Button variant="ghost" disabled={busy} onClick={() => act("/restart")}><RefreshCw size={16} className="mr-2" /> Reiniciar</Button>
                <Button variant="ghost" disabled={busy} onClick={() => act("/disconnect")}><Unplug size={16} className="mr-2" /> Desconectar</Button>
              </div>
            </div>
          )}

          {working && (
            <div className={cx(card, "mt-6 flex items-center gap-3 text-sm text-soft")}>
              <Loader2 size={18} className="animate-spin text-brand" /> {s === "reconnecting" ? "Reconectando ao WhatsApp..." : "Iniciando a instância..."}
              <Button variant="ghost" className="ml-auto h-9" disabled={busy} onClick={() => act("/stop")}>Parar</Button>
            </div>
          )}

          {s === "awaiting_qr" && (
            <div className={cx(card, "mt-6 text-center")}>
              {conn?.qr ? <img src={conn.qr} alt="QR Code do WhatsApp" className="mx-auto size-64 rounded-xl bg-white p-2" /> : <Loader2 className="mx-auto animate-spin text-brand" />}
              <p className="mt-4 text-sm text-soft">No WhatsApp, abra Aparelhos conectados, toque em Conectar um aparelho e aponte a câmera para o QR Code.</p>
              <p className="mt-1 text-xs text-mute">O QR Code se renova sozinho. Se a vinculação falhar, gere um novo.</p>
              <div className="mt-4 flex justify-center gap-2">
                <Button variant="ghost" disabled={busy} onClick={() => act("/connect", { method: "qr" })}>Gerar novo QR Code</Button>
                <Button variant="ghost" disabled={busy} onClick={() => act("/stop")}>Cancelar</Button>
              </div>
            </div>
          )}

          {s === "awaiting_code" && (
            <div className={cx(card, "mt-6 text-center")}>
              <p className="text-xs text-mute">Código de vinculação</p>
              <p className="mt-2 font-mono text-3xl font-bold tracking-widest text-white">{conn?.code?.match(/.{1,4}/g)?.join("-")}</p>
              <Button variant="ghost" className="mt-3 h-9" onClick={() => conn?.code && copyCode(conn.code)}><Copy size={14} className="mr-2" /> {copied ? "Copiado" : "Copiar código"}</Button>
              <p className="mt-4 text-sm text-soft">No WhatsApp, abra Aparelhos conectados, toque em Conectar um aparelho, depois em Conectar com número de telefone e digite o código.</p>
              <p className="mt-1 text-xs text-mute">O código expira em poucos minutos. Se expirar, gere outro.</p>
              <div className="mt-4 flex justify-center gap-2">
                <Button variant="ghost" disabled={busy || phone.replace(/\D/g, "").length < 10} onClick={() => act("/connect", { method: "code", phone })}>Gerar novo código</Button>
                <Button variant="ghost" disabled={busy} onClick={() => act("/stop")}>Cancelar</Button>
              </div>
            </div>
          )}

          {idle && conn?.hasSession && (
            <div className={cx(card, "mt-6")}>
              <p className="text-sm text-soft">A sessão do WhatsApp está salva. Inicie o bot para voltar a ficar online.</p>
              <div className="mt-4 flex gap-2">
                <Button disabled={busy} onClick={() => act("/start")}><Play size={16} className="mr-2" /> Iniciar</Button>
                <Button variant="ghost" disabled={busy} onClick={() => act("/disconnect")}><Unplug size={16} className="mr-2" /> Desconectar</Button>
              </div>
            </div>
          )}

          {idle && conn && !conn.hasSession && (
            <div className={cx(card, "mt-6")}>
              <h2 className="font-semibold text-white">Conectar ao WhatsApp</h2>
              <p className="mt-1 text-xs text-mute">Nunca pedimos a senha do WhatsApp nem códigos de SMS. Use um número de teste: bots não oficiais podem causar banimento.</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {(["qr", "code"] as const).map((t) => (
                  <button key={t} type="button" onClick={() => setTab(t)} className={cx("h-10 rounded-lg border text-sm", tab === t ? "border-brand bg-brand/10 text-white" : "border-white/10 text-mute")}>{t === "qr" ? "QR Code" : "Código de vinculação"}</button>
                ))}
              </div>
              {tab === "code" && (
                <div className="mt-4">
                  <label className="mb-1 block text-xs text-mute">Número com código do país (só números)</label>
                  <input className={input} inputMode="numeric" placeholder="5511912345678" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
              )}
              <Button className="mt-4 w-full" disabled={busy || (tab === "code" && phone.replace(/\D/g, "").length < 10)} onClick={() => act("/connect", tab === "qr" ? { method: "qr" } : { method: "code", phone })}>
                {busy ? "Aguarde..." : tab === "qr" ? "Gerar QR Code" : "Gerar código"}
              </Button>
            </div>
          )}

          <Settings id={id} online={connected} />

          <div className={cx(card, "mt-4")}>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-white">Logs</h2>
              <Button variant="ghost" className="h-9" onClick={loadLogs}>{logs === null ? "Ver logs" : "Atualizar"}</Button>
            </div>
            {logs !== null && (
              <pre className="mt-3 max-h-64 overflow-auto rounded-lg bg-ink p-3 text-[11px] leading-relaxed text-soft">{logs.length ? logs.join("\n") : "Nenhum log ainda."}</pre>
            )}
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
