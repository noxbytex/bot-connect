import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: { ink: { DEFAULT: "#080808", 2: "#111111", 3: "#1B1B1B" }, mute: "#777777", soft: "#D0D0D0", brand: "#3B82F6", ok: "#22C55E" },
    fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"] },
  } },
  plugins: [],
} satisfies Config;
