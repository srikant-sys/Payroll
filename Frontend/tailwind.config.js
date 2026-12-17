/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  // Preflight off: the payroll stylesheet (src/shared/styles/payroll.css)
  // owns base element styles, so Tailwind must not reset headings/lists/borders.
  corePlugins: { preflight: false },
  theme: {
    extend: {
      // midnight/accent/gold + shadows/animations below are ported from
      // NovaHR's tailwind.config.js so pages copied from NovaHR (see
      // src/shared/novaHRcomponents, src/modules/*/*.tsx) render with the
      // same look as the standalone NovaHR app.
      colors: {
        midnight: {
          50: "#f6f6f7", 100: "#ececee", 200: "#d7d7db", 300: "#b4b4bb",
          400: "#8a8a92", 500: "#5d5d64", 600: "#3f3f45", 700: "#27272b",
          800: "#19191c", 900: "#0f0f11", 950: "#070708",
        },
        accent: {
          50: "#eef7f8", 100: "#d5ecef", 200: "#aad8dd", 300: "#74bcc5",
          400: "#3f9aa6", 500: "#1d7f8c", 600: "#166673", 700: "#12525d",
          800: "#0f424b", 900: "#0b333a",
        },
        gold: {
          400: "#e9c46a", 500: "#d4a73a", 600: "#b8862a",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        display: ["Sora", "Inter", "system-ui", "sans-serif"],
      },
      letterSpacing: {
        tightest: "-0.03em",
      },
      boxShadow: {
        card: "0 1px 2px rgba(11,15,46,0.05), 0 1px 3px rgba(11,15,46,0.08)",
        "card-lg": "0 10px 24px -8px rgba(11,15,46,0.14), 0 2px 6px -2px rgba(11,15,46,0.06)",
        "card-xl": "0 24px 48px -12px rgba(11,15,46,0.22), 0 6px 14px -6px rgba(11,15,46,0.10)",
        panel: "-12px 0 40px rgba(11,15,46,0.16)",
        glow: "0 0 0 1px rgba(255,0,102,0.25), 0 8px 28px -6px rgba(255,0,102,0.35)",
        "inner-top": "inset 0 1px 0 rgba(255,255,255,0.06)",
      },
      backgroundImage: {
        "brand-grad": "linear-gradient(135deg, #19191c 0%, #070708 100%)",
        "cyan-grad": "linear-gradient(135deg, #3f9aa6 0%, #1d7f8c 100%)",
      },
      keyframes: {
        fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } },
        modalOpen: {
          from: { opacity: 0, transform: "translateY(16px) scale(.97)" },
          to: { opacity: 1, transform: "translateY(0) scale(1)" },
        },
        "slide-in": { "0%": { transform: "translateX(100%)" }, "100%": { transform: "translateX(0)" } },
        "fade-in": { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        "fade-up": { "0%": { opacity: "0", transform: "translateY(14px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-10px)" } },
        "float-slow": { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-16px)" } },
        "glow-pulse": { "0%,100%": { opacity: "0.5" }, "50%": { opacity: "0.9" } },
        "spin-slow": { to: { transform: "rotate(360deg)" } },
      },
      animation: {
        "slide-in": "slide-in 0.22s cubic-bezier(0.4,0,0.2,1)",
        "fade-in": "fade-in 0.18s ease-out",
        "fade-up": "fade-up 0.5s cubic-bezier(0.16,1,0.3,1) both",
        float: "float 6s ease-in-out infinite",
        "float-slow": "float-slow 9s ease-in-out infinite",
        "glow-pulse": "glow-pulse 5s ease-in-out infinite",
        "spin-slow": "spin-slow 28s linear infinite",
      },
    },
  },
  plugins: [],
};
