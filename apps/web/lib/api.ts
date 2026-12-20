// Cliente da API REST. Falhas de rede são mostradas ao usuário, nunca simuladas.
const BASE = "/api"; // repassado para a API pelo next.config.mjs
export type ApiResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`${BASE}${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init.headers } });
    const body = await res.json().catch(() => ({}));
    if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("/auth")) window.location.href = "/login";
    if (!res.ok) return { ok: false, error: body.error ?? "Não foi possível concluir a ação." };
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, error: "Não foi possível conectar ao servidor. Tente novamente em instantes." };
  }
}
