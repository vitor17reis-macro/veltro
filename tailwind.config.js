/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      colors: {
        zinc: {
          950: "#09090b",
          900: "#18181b",
          800: "#27272a",
          700: "#3f3f46",
          600: "#52525b",
          500: "#71717a",
          400: "#a1a1aa",
          300: "#d4d4d8",
          200: "#e4e4e7",
          100: "#f4f4f5",
        },
        emerald: { DEFAULT: "#10b981", subtle: "#10b98115" },
        rose:    { DEFAULT: "#f43f5e", subtle: "#f43f5e15" },
        blue:    { DEFAULT: "#3b82f6", subtle: "#3b82f615" },
        violet:  { DEFAULT: "#8b5cf6", subtle: "#8b5cf615" },
        amber:   { DEFAULT: "#f59e0b", subtle: "#f59e0b15" },
      },
      borderRadius: { xl: "12px", "2xl": "16px", "3xl": "20px" },
    },
  },
  plugins: [],
};
