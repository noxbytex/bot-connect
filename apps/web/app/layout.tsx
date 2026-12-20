import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
const sans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-sans" });
export const metadata: Metadata = { title: "BOT CONNECT", description: "Hospede, conecte e gerencie seus bots de WhatsApp." };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR" className={sans.variable}><body>{children}</body></html>;
}
