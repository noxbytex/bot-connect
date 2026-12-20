import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import express, { type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { z } from "zod";
import { migrate, pool } from "./db";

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

app.get("/instances", requireAuth, ah(async (_req, res) => {
  const r = await pool.query<{ id: string; name: string; type: string; status: string }>("select id, name, type, status from instances where user_id = $1 order by created_at", [(res.locals.user as Me).id]);
  // O estado real (online, tempo ligado) sera medido pelo worker na Etapa 6.
  // Ate la nenhuma instancia e marcada como online, pois nenhum processo existe.
  return res.json(r.rows.map((i) => ({ ...i, online: false, uptimeSeconds: 0 })));
}));

const createSchema = z.object({
  name: z.string().trim().min(3, "Dê um nome com pelo menos 3 caracteres.").max(30, "O nome pode ter no máximo 30 caracteres."),
  type: z.enum(["rimuru", "nazuna"], { errorMap: () => ({ message: "Escolha o RIMURU ou a NAZUNA." }) }),
});
const idSchema = z.string().uuid();
const MAX_INSTANCES = 2; // limite de uso por conta (sera configuravel no painel admin)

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
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(404).json({ error: "Bot não encontrado." });
  const r = await pool.query<{ id: string; name: string; type: string; status: string; created_at: Date }>(
    "select id, name, type, status, created_at from instances where id = $1 and user_id = $2",
    [id.data, (res.locals.user as Me).id],
  );
  if (!r.rows[0]) return res.status(404).json({ error: "Bot não encontrado." });
  return res.json({ ...r.rows[0], online: false });
}));

app.delete("/instances/:id", requireAuth, ah(async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(404).json({ error: "Bot não encontrado." });
  const r = await pool.query("delete from instances where id = $1 and user_id = $2", [id.data, (res.locals.user as Me).id]);
  if (!r.rowCount) return res.status(404).json({ error: "Bot não encontrado." });
  return res.json({ ok: true });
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
const port = Number(process.env.PORT ?? 4000);
migrate()
  .then(() => app.listen(port, () => console.log(`API ouvindo na porta ${port}`)))
  .catch((e: Error) => {
    console.error("Falha ao iniciar:", e.message);
    process.exit(1);
  });
