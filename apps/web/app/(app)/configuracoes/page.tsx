"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui";

type Me = { username: string; email: string };

export default function Settings() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    api<Me>("/me").then((r) => r.ok && setMe(r.data));
  }, []);

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    router.push("/login");
  }

  return (
    <main className="mx-auto max-w-xl px-5 py-8">
      <h1 className="mb-6 text-2xl font-bold text-white">Configurações</h1>
      <div className="space-y-4 rounded-2xl border border-white/10 bg-ink-2 p-5">
        <div><p className="text-xs text-mute">Nome de usuário</p><p className="text-white">{me?.username ?? "..."}</p></div>
        <div><p className="text-xs text-mute">E-mail</p><p className="text-white">{me?.email ?? "..."}</p></div>
      </div>
      <Button variant="ghost" onClick={logout} className="mt-6"><LogOut size={16} className="mr-2" /> Sair da conta</Button>
    </main>
  );
}
