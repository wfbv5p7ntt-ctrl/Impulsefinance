import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Couleurs du cabinet : à ajuster à la charte Impulse Finance
        brand: {
          50: "#eef4ff",
          100: "#dbe6fe",
          500: "#2f5bd3",
          600: "#2449b0",
          700: "#1d3a8a",
          900: "#0f1d45",
        },
      },
      fontFamily: { sans: ["Inter", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
export default config;
