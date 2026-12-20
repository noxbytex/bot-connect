export type BotType = "rimuru" | "nazuna";
export const BOTS: Record<BotType, { name: string; img: string }> = {
  rimuru: { name: "RIMURU", img: "/bots/rimuru.jpg" },
  nazuna: { name: "NAZUNA", img: "/bots/nazuna.jpg" },
};
const LABELS: Record<string, string> = { awaiting_connection: "Aguardando conexão" };
export const statusLabel = (s: string) => LABELS[s] ?? s;
