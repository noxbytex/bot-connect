import { execFile, spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pool } from "./db";
import { decrypt } from "./secrets";

export type BotType = "rimuru" | "nazuna";
export type State = "starting" | "awaiting_qr" | "awaiting_code" | "connected" | "reconnecting" | "stopped" | "error";
export type Method = "qr" | "code" | "none";
export type InstanceRef = { id: string; userId: string; type: BotType; name: string };
export type Settings = { botName?: string; prefix?: string; apiKeyEnc?: string; ownerNumber?: string };
type Msg = { type: string; qr?: string; code?: string; jid?: string | null; message?: string };

type Runtime = {
  ref: InstanceRef; child: ChildProcess | null; state: State; method: Method; phone?: string;
  qr?: string; code?: string; error?: string; connectedAt: number | null; restarts: number;
  stopping: boolean; loggedOut: boolean; everConnected: boolean; authNotified: boolean;
  restartTimes: number[]; logs: string[];
};

const ROOT = path.resolve(__dirname, "..", "..", "..");
const BOTS_DIR = process.env.BOTS_DIR ?? path.join(ROOT, ".bots");
const BIN_DIR = process.env.TOOLS_DIR ?? path.join(ROOT, ".bin"); // yt-dlp e ffmpeg baixados no build
const BOT_HEAP_MB = Number(process.env.BOT_MAX_MEMORY_MB ?? 300);
const WORK_DIR = process.env.INSTANCES_DIR ?? path.join(os.tmpdir(), "bot-connect-instances");
// Limite de bots rodando ao mesmo tempo neste servidor (o plano gratuito tem pouca memoria).
const MAX_RUNNING = Number(process.env.MAX_RUNNING_BOTS ?? 1);
const runtimes = new Map<string, Runtime>();
let shuttingDown = false;

const ownerPlaceholder = "0000000000";
const maskPhone = (n: string) => `${n.slice(0, 2)}${"*".repeat(Math.max(n.length - 6, 3))}${n.slice(-4)}`;

function rssMb(pid: number): number | null {
  try {
    const m = /VmRSS:\s+(\d+) kB/.exec(readFileSync(`/proc/${pid}/status`, "utf8"));
    return m ? Math.round(Number(m[1]) / 1024) : null;
  } catch {
    return null;
  }
}

function pushLog(rt: Runtime, chunk: string) {
  for (const line of chunk.split(/\r?\n/)) {
    if (line.trim()) rt.logs.push(`${new Date().toISOString().slice(11, 19)} ${line.slice(0, 300)}`);
  }
  if (rt.logs.length > 200) rt.logs.splice(0, rt.logs.length - 200);
}

async function notify(userId: string, kind: string, title: string, body: string) {
  try {
    await pool.query("insert into notifications (user_id, kind, title, body) values ($1, $2, $3, $4)", [userId, kind, title, body]);
  } catch (e) {
    console.error("Falha ao registrar notificação:", (e as Error).message);
  }
}

async function setStatus(id: string, status: string) {
  try {
    await pool.query("update instances set status = $2 where id = $1", [id, status]);
  } catch (e) {
    console.error("Falha ao atualizar estado:", (e as Error).message);
  }
}

export async function getSettings(id: string): Promise<Settings> {
  const r = await pool.query<{ settings: Settings }>("select settings from instances where id = $1", [id]);
  return r.rows[0]?.settings ?? {};
}
export async function saveSettings(id: string, patch: Settings) {
  await pool.query("update instances set settings = settings || $2::jsonb where id = $1", [id, JSON.stringify(patch)]);
}
export async function hasSavedSession(id: string): Promise<boolean> {
  const r = await pool.query("select 1 from wa_auth where instance_id = $1 and key = 'creds'", [id]);
  return (r.rowCount ?? 0) > 0;
}
async function wipeSession(id: string) {
  await pool.query("delete from wa_auth where instance_id = $1", [id]);
  await pool.query("update instances set status = 'disconnected', phone_masked = null where id = $1", [id]);
}

// Estado real da instancia: so e "online" se o processo existe E o WhatsApp confirmou a conexao.
export type LiveView = { state: State; online: boolean; qr?: string; code?: string; error?: string; uptimeSeconds: number; memoryMb: number | null; restarts: number };
export function live(id: string): LiveView {
  const rt = runtimes.get(id);
  if (!rt) return { state: "stopped", online: false, uptimeSeconds: 0, memoryMb: null, restarts: 0 };
  const online = rt.state === "connected" && rt.child !== null;
  return {
    state: rt.state, online, qr: rt.qr, code: rt.code, error: rt.error,
    uptimeSeconds: online && rt.connectedAt ? Math.floor((Date.now() - rt.connectedAt) / 1000) : 0,
    memoryMb: rt.child?.pid ? rssMb(rt.child.pid) : null,
    restarts: rt.restarts,
  };
}
export const logsOf = (id: string) => runtimes.get(id)?.logs ?? [];

// Cada instancia roda numa copia propria do bot (diretorio de dados isolado), com node_modules compartilhado.
function prepare(ref: InstanceRef, s: Settings, apiKey: string): string {
  const src = path.join(BOTS_DIR, ref.type);
  const dir = path.join(WORK_DIR, ref.id);
  if (!existsSync(path.join(dir, "dados", "src", "connect.js"))) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    cpSync(path.join(src, "dados"), path.join(dir, "dados"), { recursive: true });
    cpSync(path.join(src, "package.json"), path.join(dir, "package.json"));
    symlinkSync(path.join(src, "node_modules"), path.join(dir, "node_modules"), "dir");
  }
  const config = {
    nomedono: "Dono",
    numerodono: s.ownerNumber || ownerPlaceholder,
    nomebot: ref.type === "rimuru" ? "Rimuru" : "Nazuna", // fixo: o menu do bot usa esse valor, nome livre pode quebrar o layout
    prefixo: s.prefix || "!",
    site_vex: "https://vexapi.com.br",
    apikey_vex: apiKey || "SUAKEY",
    lidowner: "",
    github_ofc: "https://github.com/DevTokyoVx/nazuna",
    autor: "DevTokyoVx",
    repositorio: "nazuna",
    WA_WEB_VERSION: { aviso: "Não mexa aqui, pode afetar o funcionamento do BOT.", value: [2, 3000, 1034740716] },
    globalMode: true,
    debug: false,
  };
  writeFileSync(path.join(dir, "dados", "src", "config.json"), JSON.stringify(config, null, 2));
  // Cookies opcionais para o yt-dlp (variavel YTDLP_COOKIES_B64 definida pelo operador), usados quando o YouTube bloqueia o servidor.
  if (process.env.YTDLP_COOKIES_B64) writeFileSync(path.join(dir, "cookies.txt"), Buffer.from(process.env.YTDLP_COOKIES_B64, "base64"), { mode: 0o600 });
  return dir;
}

export async function startInstance(ref: InstanceRef, method: Method, phone?: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const existing = runtimes.get(ref.id);
  if (existing?.child) return { ok: false, error: "Esta instância já está em execução." }; // protecao contra inicializacao duplicada
  if (!existsSync(path.join(BOTS_DIR, ref.type, "dados", "src", "connect.js"))) {
    return { ok: false, error: "Este bot ainda não está instalado no servidor." };
  }
  const running = [...runtimes.values()].filter((r) => r.child).length;
  if (running >= MAX_RUNNING) {
    return { ok: false, error: "O servidor atingiu o limite de bots em execução ao mesmo tempo. Tente novamente mais tarde." };
  }
  const rt: Runtime = existing ?? {
    ref, child: null, state: "starting", method, connectedAt: null, restarts: 0, stopping: false, loggedOut: false,
    everConnected: false, authNotified: false, restartTimes: [], logs: [],
  };
  Object.assign(rt, { ref, method, phone, state: "starting" as State, qr: undefined, code: undefined, error: undefined, stopping: false, loggedOut: false, connectedAt: null, authNotified: false });
  runtimes.set(ref.id, rt);

  const s = await getSettings(ref.id);
  let apiKey = "";
  try { apiKey = s.apiKeyEnc ? decrypt(s.apiKeyEnc) : ""; } catch { apiKey = ""; }
  let dir: string;
  try {
    dir = prepare(ref, s, apiKey);
  } catch (e) {
    console.error("Falha ao preparar instância:", (e as Error).message);
    rt.state = "error";
    rt.error = "Falha ao preparar a instância no servidor.";
    return { ok: false, error: rt.error };
  }

  // O bot recebe so o que precisa (nao herda as demais variaveis do servidor).
  const child = spawn(process.execPath, [`--max-old-space-size=${BOT_HEAP_MB}`, "dados/src/connect.js"], {
    cwd: dir,
    stdio: ["ignore", "pipe", "pipe", "ipc"],
    env: {
      PATH: [BIN_DIR, path.dirname(process.execPath), process.env.PATH ?? ""].join(path.delimiter), HOME: dir, NODE_ENV: "production",
      DATABASE_URL: process.env.DATABASE_URL ?? "",
      BOTCONNECT: "1", BOTCONNECT_INSTANCE: ref.id, BOTCONNECT_SECRET: process.env.SESSION_SECRET ?? "",
      BOTCONNECT_METHOD: method, BOTCONNECT_PHONE: phone ?? "",
      YTDLP_COOKIES: process.env.YTDLP_COOKIES_B64 ? path.join(dir, "cookies.txt") : "", YTDLP_PROXY: process.env.YTDLP_PROXY ?? "",
    },
  });
  rt.child = child;
  await setStatus(ref.id, "connecting");
  child.stdout?.on("data", (d: Buffer) => pushLog(rt, d.toString()));
  child.stderr?.on("data", (d: Buffer) => pushLog(rt, d.toString()));
  child.on("message", (m) => void onMessage(rt, m as Msg));
  child.on("exit", (code, signal) => void onExit(rt, child, code, signal));
  child.on("error", (e) => pushLog(rt, `Erro no processo: ${e.message}`));
  return { ok: true };
}

async function onMessage(rt: Runtime, m: Msg) {
  const { ref } = rt;
  if (m.type === "qr" && m.qr) {
    rt.state = "awaiting_qr";
    rt.qr = m.qr;
    if (rt.method === "none" && !rt.authNotified) {
      rt.authNotified = true;
      await notify(ref.userId, "alert", "Autenticação necessária", `${ref.name} precisa ser conectado de novo ao WhatsApp.`);
    }
  } else if (m.type === "code" && m.code) {
    rt.state = "awaiting_code";
    rt.code = m.code;
  } else if (m.type === "open") {
    const number = (m.jid ?? "").split(":")[0].split("@")[0].replace(/\D/g, "");
    const wasReconnect = rt.everConnected;
    rt.state = "connected";
    rt.everConnected = true;
    rt.connectedAt = rt.connectedAt ?? Date.now();
    rt.qr = undefined; rt.code = undefined; rt.error = undefined;
    await pool.query("update instances set status = 'connected', phone_masked = $2 where id = $1", [ref.id, number ? maskPhone(number) : null]);
    await notify(ref.userId, "success", wasReconnect ? "Reconexão concluída" : "Conexão estabelecida", `${ref.name} está conectado ao WhatsApp.`);
    // O numero conectado passa a ser o "dono" do bot. Reinicia uma vez para o bot ler esse valor.
    const s = await getSettings(ref.id);
    if (number && s.ownerNumber !== number) {
      await saveSettings(ref.id, { ownerNumber: number });
      setTimeout(() => void restartInstance(ref), 6000);
    }
  } else if (m.type === "close") {
    if (rt.state === "connected") {
      rt.state = "reconnecting";
      await setStatus(ref.id, "reconnecting");
      await notify(ref.userId, "warning", "Bot desconectado", `${ref.name} perdeu a conexão e está tentando reconectar.`);
    }
  } else if (m.type === "logged_out") {
    rt.loggedOut = true;
    await wipeSession(ref.id);
    await notify(ref.userId, "alert", "Autenticação necessária", `${ref.name} foi desvinculado do WhatsApp. Conecte novamente para usar.`);
  } else if (m.type === "error") {
    rt.state = "error";
    rt.error = m.message ?? "Erro na conexão.";
  }
}

async function onExit(rt: Runtime, child: ChildProcess, code: number | null, signal: NodeJS.Signals | null) {
  if (rt.child !== child || shuttingDown) return;
  rt.child = null;
  rt.connectedAt = null;
  pushLog(rt, `Processo encerrado (código ${code ?? "-"}, sinal ${signal ?? "-"}).`);
  const { ref } = rt;
  if (rt.stopping || rt.loggedOut) {
    rt.state = "stopped"; rt.qr = undefined; rt.code = undefined;
    await setStatus(ref.id, rt.loggedOut ? "disconnected" : "stopped");
    return;
  }
  if (!rt.everConnected && rt.method !== "none") {
    rt.state = "error"; rt.qr = undefined; rt.code = undefined;
    rt.error = rt.error ?? "A conexão foi encerrada antes de concluir a vinculação.";
    await setStatus(ref.id, "error");
    await notify(ref.userId, "alert", "Falha na inicialização", `${ref.name} não conseguiu concluir a vinculação.`);
    return;
  }
  // Recuperacao automatica com espera crescente; para apos 5 quedas em 10 minutos.
  const now = Date.now();
  rt.restartTimes = rt.restartTimes.filter((t) => now - t < 10 * 60 * 1000);
  if (rt.restartTimes.length >= 5) {
    rt.state = "error";
    rt.error = "O bot caiu várias vezes seguidas e foi parado. Verifique os logs e inicie de novo.";
    await setStatus(ref.id, "error");
    await notify(ref.userId, "alert", "Falha na inicialização", `${ref.name} foi parado após várias quedas seguidas.`);
    return;
  }
  rt.restartTimes.push(now);
  rt.restarts++;
  rt.state = "reconnecting";
  await setStatus(ref.id, "reconnecting");
  await notify(ref.userId, "info", "Reinicialização automática", `${ref.name} foi reiniciado automaticamente.`);
  const delay = Math.min(5000 * 2 ** (rt.restartTimes.length - 1), 60000);
  setTimeout(() => {
    if (rt.stopping || rt.child || shuttingDown) return;
    void startInstance(ref, "none").then((r) => {
      if (!r.ok) { rt.state = "error"; rt.error = r.error; void setStatus(ref.id, "error"); }
    });
  }, delay);
}

const waitExit = (c: ChildProcess, ms: number) =>
  new Promise<void>((resolve) => {
    if (c.exitCode !== null) return resolve();
    const t = setTimeout(resolve, ms);
    c.once("exit", () => { clearTimeout(t); resolve(); });
  });

export async function stopInstance(id: string): Promise<void> {
  const rt = runtimes.get(id);
  if (!rt?.child) return;
  rt.stopping = true;
  const child = rt.child;
  const killer = setTimeout(() => child.kill("SIGKILL"), 5000);
  child.kill("SIGTERM");
  await waitExit(child, 7000);
  clearTimeout(killer);
}

export async function restartInstance(ref: InstanceRef) {
  await stopInstance(ref.id);
  return startInstance(ref, "none");
}

// Desvincula o aparelho no WhatsApp e apaga a sessao guardada.
export async function logoutInstance(ref: InstanceRef) {
  const rt = runtimes.get(ref.id);
  if (rt?.child) {
    rt.loggedOut = true;
    try { rt.child.send({ type: "logout" }); } catch { /* canal fechado */ }
    await waitExit(rt.child, 10000);
    if (rt.child) { rt.child.kill("SIGKILL"); await waitExit(rt.child, 3000); }
  }
  await wipeSession(ref.id);
  if (rt) rt.state = "stopped";
}

export async function purgeInstance(id: string) {
  await stopInstance(id);
  runtimes.delete(id);
  rmSync(path.join(WORK_DIR, id), { recursive: true, force: true });
}

// Ao ligar a API (ex.: o servidor reiniciou), retoma os bots que estavam conectados.
export async function resumeAll() {
  const r = await pool.query<{ id: string; user_id: string; type: BotType; name: string }>(
    "select id, user_id, type, name from instances where status in ('connected', 'connecting', 'reconnecting') order by created_at limit $1",
    [MAX_RUNNING],
  );
  await pool.query("update instances set status = 'stopped' where status in ('connected', 'connecting', 'reconnecting')");
  for (const i of r.rows) {
    const out = await startInstance({ id: i.id, userId: i.user_id, type: i.type, name: i.name }, "none");
    console.log(out.ok ? `Instância ${i.id} retomada.` : `Falha ao retomar ${i.id}: ${out.error}`);
  }
}

export function shutdownAll() {
  shuttingDown = true;
  for (const rt of runtimes.values()) rt.child?.kill("SIGTERM");
}

// Atualiza o yt-dlp ao ligar (o YouTube muda com frequencia). Melhor esforco: falhas sao ignoradas.
export function updateTools() {
  const y = path.join(BIN_DIR, "yt-dlp");
  if (existsSync(y)) execFile(y, ["-U"], { timeout: 60000 }, () => undefined);
}
