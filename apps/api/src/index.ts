import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import express, { type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { z } from "zod";
import QRCode from "qrcode";
import { migrate, pool } from "./db";
import { encrypt } from "./secrets";
import {
  getSettings, hasSavedSession, live, logoutInstance, logsOf, purgeInstance, restartInstance, resumeAll, saveSettings,
  shutdownAll, startInstance, stopInstance, type BotType, type InstanceRef, type Settings,
} from "./workers";

const COOKIE = "bc_session";
const PROD = process.env.NODE_ENV === "production";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
// Hash falso para o login gastar o mesmo tempo mesmo quando o e-mail nao existe.
const DUMMY = bcrypt.hashSync("senha-falsa-para-igualar-o-tempo", 12);

type Me = { id: string; username: string; email: string; role: string };
type Handler = (req: Request, res: Response) => Promise<unknown>;
const ah = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  fn(req, res).catch(next);
};

const app = express();
app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

// O site chama a API por tras da Vercel, entao o IP visto aqui pode ser compartilhado:
// por isso o limite por IP e folgado e o limite por e-mail e o que protege o login.
const windowMs = 15 * 60 * 1000;
const byIp = rateLimit({ windowMs, limit: 100, standardHeaders: true, legacyHeaders: false, message: { error: "Muitas tentativas. Aguarde alguns minutos." } });
const byEmail = rateLimit({
  windowMs, limit: 8, standardHeaders: true, legacyHeaders: false, skipSuccessfulRequests: true,
  message: { error: "Muitas tentativas. Aguarde alguns minutos." },
  keyGenerator: (req) => String(req.body?.email ?? "").toLowerCase().slice(0, 254) || "anonimo",
});

const email = z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(254);
const registerSchema = z
  .object({
    username: z.string().trim().regex(/^[A-Za-z0-9_.-]{3,24}$/, "Use de 3 a 24 caracteres: letras, números, ponto, hífen ou sublinhado."),
    email,
    password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres.").max(72, "A senha pode ter no máximo 72 caracteres."),
    confirm: z.string(),
    terms: z.string().min(1, "Aceite os termos para continuar."),
  })
  .refine((d) => d.password === d.confirm, { message: "As senhas não coincidem.", path: ["confirm"] });
const loginSchema = z.object({ email, password: z.string().min(1).max(72), remember: z.boolean().optional() });

async function startSession(res: Response, userId: string, remember: boolean) {
  const token = randomBytes(32).toString("hex");
  const days = remember ? 30 : 1;
  // Guardamos so o hash do token: quem ler o banco nao consegue usar as sessoes.
  await pool.query("insert into sessions (user_id, token_hash, expires_at) values ($1, $2, now() + make_interval(days => $3))", [userId, sha(token), days]);
  res.cookie(COOKIE, token, { httpOnly: true, secure: PROD, sameSite: "lax", maxAge: days * 86400000, path: "/" });
}

const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token: unknown = req.cookies?.[COOKIE];
    if (typeof token !== "string") return res.status(401).json({ error: "Não autenticado." });
    const r = await pool.query<Me>(
      "select u.id, u.username, u.email, u.role from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now() and not u.suspended",
      [sha(token)],
    );
    if (!r.rows[0]) return res.status(401).json({ error: "Sessão expirada. Entre novamente." });
    res.locals.user = r.rows[0];
    next();
  } catch (e) {
    next(e);
  }
};

// Nao toca no banco de proposito: o Neon gratuito "dorme" quando parado.
app.get("/health", (_req, res) => res.json({ ok: true }));

app.post("/auth/register", byIp, ah(async (req, res) => {
  const p = registerSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0]?.message ?? "Dados inválidos." });
  const hash = await bcrypt.hash(p.data.password, 12);
  try {
    const r = await pool.query<{ id: string }>("insert into users (username, email, password_hash) values ($1, $2, $3) returning id", [p.data.username, p.data.email, hash]);
    await startSession(res, r.rows[0].id, false);
    return res.status(201).json({ ok: true });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return res.status(409).json({ error: "E-mail ou nome de usuário já cadastrado." });
    throw e;
  }
}));

app.post("/auth/login", byIp, byEmail, ah(async (req, res) => {
  const p = loginSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Informe um e-mail e uma senha válidos." });
  const r = await pool.query<{ id: string; password_hash: string; suspended: boolean }>("select id, password_hash, suspended from users where email = $1", [p.data.email]);
  const u = r.rows[0];
  const ok = await bcrypt.compare(p.data.password, u?.password_hash ?? DUMMY);
  if (!u || !ok) return res.status(401).json({ error: "E-mail ou senha incorretos." });
  if (u.suspended) return res.status(403).json({ error: "Conta suspensa. Entre em contato com o suporte." });
  await pool.query("delete from sessions where expires_at < now()");
  await startSession(res, u.id, !!p.data.remember);
  return res.json({ ok: true });
}));

app.post("/auth/logout", ah(async (req, res) => {
  const token: unknown = req.cookies?.[COOKIE];
  if (typeof token === "string") await pool.query("delete from sessions where token_hash = $1", [sha(token)]);
  res.clearCookie(COOKIE, { path: "/" });
  return res.json({ ok: true });
}));

app.get("/me", requireAuth, (_req, res) => {
  const { username, email, role } = res.locals.user as Me;
  res.json({ username, email, role });
});

const createSchema = z.object({
  name: z.string().trim().min(3, "Dê um nome com pelo menos 3 caracteres.").max(30, "O nome pode ter no máximo 30 caracteres."),
  type: z.enum(["rimuru", "nazuna"], { errorMap: () => ({ message: "Escolha o RIMURU ou a NAZUNA." }) }),
});
const idSchema = z.string().uuid();
const MAX_INSTANCES = 2; // limite de uso por conta (sera configuravel no painel admin)
const NOT_FOUND = { error: "Bot não encontrado." };

type Inst = { id: string; user_id: string; name: string; type: BotType; status: string; phone_masked: string | null; created_at: Date };
async function owned(req: Request, res: Response): Promise<Inst | null> {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return null;
  const r = await pool.query<Inst>("select id, user_id, name, type, status, phone_masked, created_at from instances where id = $1 and user_id = $2", [id.data, (res.locals.user as Me).id]);
  return r.rows[0] ?? null;
}
const refOf = (i: Inst): InstanceRef => ({ id: i.id, userId: i.user_id, type: i.type, name: i.name });

app.get("/instances", requireAuth, ah(async (_req, res) => {
  const r = await pool.query<{ id: string; name: string; type: BotType; status: string }>("select id, name, type, status from instances where user_id = $1 order by created_at", [(res.locals.user as Me).id]);
  return res.json(r.rows.map((i) => { const v = live(i.id); return { ...i, online: v.online, uptimeSeconds: v.uptimeSeconds }; }));
}));

app.post("/instances", requireAuth, ah(async (req, res) => {
  const p = createSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0]?.message ?? "Dados inválidos." });
  const uid = (res.locals.user as Me).id;
  const c = await pool.query<{ n: string }>("select count(*)::text as n from instances where user_id = $1", [uid]);
  if (Number(c.rows[0].n) >= MAX_INSTANCES) return res.status(403).json({ error: `Limite de ${MAX_INSTANCES} bots por conta atingido.` });
  const r = await pool.query<{ id: string }>("insert into instances (user_id, name, type) values ($1, $2, $3) returning id", [uid, p.data.name, p.data.type]);
  return res.status(201).json({ id: r.rows[0].id });
}));

app.get("/instances/:id", requireAuth, ah(async (req, res) => {
  const i = await owned(req, res);
  if (!i) return res.status(404).json(NOT_FOUND);
  return res.json({ id: i.id, name: i.name, type: i.type, status: i.status, created_at: i.created_at, phoneMasked: i.phone_masked, online: live(i.id).online });
}));

app.delete("/instances/:id", requireAuth, ah(async (req, res) => {
  const i = await owned(req, res);
  if (!i) return res.status(404).json(NOT_FOUND);
  await logoutInstance(refOf(i));
  await purgeInstance(i.id);
  await pool.query("delete from instances where id = $1 and user_id = $2", [i.id, i.user_id]);
  return res.json({ ok: true });
}));

// Estado em tempo real (o site consulta a cada poucos segundos).
app.get("/instances/:id/connection", requireAuth, ah(async (req, res) => {
  const i = await owned(req, res);
  if (!i) return res.status(404).json(NOT_FOUND);
  const v = live(i.id);
  const qr = v.qr ? await QRCode.toDataURL(v.qr, { margin: 1, width: 300 }) : undefined;
  return res.json({ state: v.state, online: v.online, qr, code: v.code, error: v.error, uptimeSeconds: v.uptimeSeconds, memoryMb: v.memoryMb, restarts: v.restarts, phoneMasked: i.phone_masked, hasSession: await hasSavedSession(i.id) });
}));

const connectSchema = z.discriminatedUnion("method", [
  z.object({ method: z.literal("qr") }),
  z.object({
    method: z.literal("code"),
    phone: z.string().transform((v) => v.replace(/\D/g, "")).pipe(z.string().regex(/^\d{10,15}$/, "Informe o número com código do país, por exemplo 5511912345678.")),
  }),
]);
const connectLimit = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (_req, res) => (res.locals.user as Me).id,
  message: { error: "Muitas tentativas de conexão. Aguarde um pouco." },
});

app.post("/instances/:id/connect", requireAuth, connectLimit, ah(async (req, res) => {
  const i = await owned(req, res);
  if (!i) return res.status(404).json(NOT_FOUND);
  const p = connectSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0]?.message ?? "Dados inválidos." });
  if (live(i.id).state === "connected") return res.status(409).json({ error: "Este bot já está conectado." });
  if (await hasSavedSession(i.id)) return res.status(409).json({ error: "Já existe uma sessão salva. Use Iniciar, ou Desconectar para vincular outro número." });
  await stopInstance(i.id); // gerar novo QR/codigo: encerra a tentativa anterior
  const out = await startInstance(refOf(i), p.data.method, p.data.method === "code" ? p.data.phone : undefined);
  if (!out.ok) return res.status(409).json({ error: out.error });
  return res.json({ ok: true });
}));

app.post("/instances/:id/start", requireAuth, ah(async (req, res) => {
  const i = await owned(req, res);
  if (!i) return res.status(404).json(NOT_FOUND);
  if (!(await hasSavedSession(i.id))) return res.status(400).json({ error: "Conecte o WhatsApp antes de iniciar." });
  const out = await startInstance(refOf(i), "none");
  if (!out.ok) return res.status(409).json({ error: out.error });
  return res.json({ ok: true });
}));

app.post("/instances/:id/stop", requireAuth, ah(async (req, res) => {
  const i = await owned(req, res);
  if (!i) return res.status(404).json(NOT_FOUND);
  await stopInstance(i.id);
  return res.json({ ok: true });
}));

app.post("/instances/:id/restart", requireAuth, ah(async (req, res) => {
  const i = await owned(req, res);
  if (!i) return res.status(404).json(NOT_FOUND);
  if (!(await hasSavedSession(i.id))) return res.status(400).json({ error: "Conecte o WhatsApp antes de reiniciar." });
  const out = await restartInstance(refOf(i));
  if (!out.ok) return res.status(409).json({ error: out.error });
  return res.json({ ok: true });
}));

app.post("/instances/:id/disconnect", requireAuth, ah(async (req, res) => {
  const i = await owned(req, res);
  if (!i) return res.status(404).json(NOT_FOUND);
  await logoutInstance(refOf(i));
  return res.json({ ok: true });
}));

app.get("/instances/:id/logs", requireAuth, ah(async (req, res) => {
  const i = await owned(req, res);
  if (!i) return res.status(404).json(NOT_FOUND);
  return res.json({ lines: logsOf(i.id) });
}));

// Configuracoes reais do bot: so os campos que existem no config.json dos bots.
const settingsSchema = z.object({
  botName: z.string().trim().min(2, "O nome precisa ter pelo menos 2 caracteres.").max(30).optional(),
  prefix: z.string().regex(/^\S$/u, "O prefixo deve ter 1 caractere, sem espaço.").optional(),
  apiKey: z.string().trim().max(200).optional(),
});

app.get("/instances/:id/settings", requireAuth, ah(async (req, res) => {
  const i = await owned(req, res);
  if (!i) return res.status(404).json(NOT_FOUND);
  const s = await getSettings(i.id);
  return res.json({ botName: s.botName ?? i.name, prefix: s.prefix ?? "!", hasApiKey: !!s.apiKeyEnc });
}));

app.put("/instances/:id/settings", requireAuth, ah(async (req, res) => {
  const i = await owned(req, res);
  if (!i) return res.status(404).json(NOT_FOUND);
  const p = settingsSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0]?.message ?? "Dados inválidos." });
  const patch: Settings = {};
  if (p.data.botName) patch.botName = p.data.botName;
  if (p.data.prefix) patch.prefix = p.data.prefix;
  if (p.data.apiKey) patch.apiKeyEnc = encrypt(p.data.apiKey); // a chave nunca e devolvida pela API
  await saveSettings(i.id, patch);
  return res.json({ ok: true, restartRequired: live(i.id).online });
}));

app.get("/notifications", requireAuth, ah(async (_req, res) => {
  const r = await pool.query("select id, kind, title, body, created_at from notifications where user_id = $1 order by created_at desc limit 50", [(res.locals.user as Me).id]);
  return res.json(r.rows);
}));

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Erro:", err.message); // nunca registrar corpo da requisicao, senhas ou tokens
  res.status(500).json({ error: "Erro interno. Tente novamente." });
});

if (!process.env.DATABASE_URL) {
  console.error("Defina DATABASE_URL (string de conexao do Neon).");
  process.exit(1);
}
if (!process.env.SESSION_SECRET) {
  console.error("Defina SESSION_SECRET (texto longo e aleatorio): ele protege as sessoes do WhatsApp e as chaves de API.");
  process.exit(1);
}
const port = Number(process.env.PORT ?? 4000);
migrate()
  .then(() => {
    app.listen(port, () => console.log(`API ouvindo na porta ${port}`));
    resumeAll().catch((e: Error) => console.error("Falha ao retomar bots:", e.message));
  })
  .catch((e: Error) => {
    console.error("Falha ao iniciar:", e.message);
    process.exit(1);
  });

process.on("SIGTERM", () => { shutdownAll(); setTimeout(() => process.exit(0), 1500); });
