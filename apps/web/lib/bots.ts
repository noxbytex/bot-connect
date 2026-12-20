export type BotType = "rimuru" | "nazuna";
export const BOTS: Record<BotType, { name: string; img: string }> = {
  rimuru: { name: "RIMURU", img: "/bots/rimuru.jpg" },
  nazuna: { name: "NAZUNA", img: "/bots/nazuna.jpg" },
};
const LABELS: Record<string, string> = {
  awaiting_connection: "Aguardando conexão",
  starting: "Iniciando",
  connecting: "Iniciando",
  awaiting_qr: "Aguardando leitura do QR Code",
  awaiting_code: "Aguardando o código no WhatsApp",
  connected: "Online",
  reconnecting: "Reconectando",
  stopped: "Parado",
  error: "Com erro",
  disconnected: "Desconectado",
};
export const statusLabel = (s: string) => LABELS[s] ?? s;
