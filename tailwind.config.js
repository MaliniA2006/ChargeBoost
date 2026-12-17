/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0F0F1A",
        panel: "#1E1E36",
        line: "#2E2E50",
        blue: "#4A90D9",
        mint: "#2ECC71",
        danger: "#E74C3C",
        amber: "#F39C12",
        copy: "#E0E0FF",
        muted: "#888888",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 16px 50px rgba(0, 0, 0, .18)",
      },
    },
  },
  plugins: [],
};
