import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Criptografia AES-256-GCM para dados sensiveis (ex.: chave de API do usuario).
// A chave vem de SESSION_SECRET (variavel de ambiente). Trocar esse valor invalida os dados ja salvos.
const key = () => createHash("sha256").update(String(process.env.SESSION_SECRET ?? "")).digest();

export function encrypt(text: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

export function decrypt(payload: string): string {
  const [iv, tag, data] = payload.split(".").map((x) => Buffer.from(x, "base64"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}
