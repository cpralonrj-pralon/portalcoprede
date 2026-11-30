import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#E2231A",
          dark: "#C91D16",
          hover: "#B91C1C",
          light: "#FEE2E2",
          50: "#FEF2F2",
          100: "#FEE2E2",
          500: "#E2231A",
          600: "#C91D16",
          700: "#B91C1C",
        },
        surface: {
          bg: "#F4F6F9",
          card: "#FFFFFF",
          border: "#D0D5DD",
          text: "#101828",
          muted: "#667085",
        },
        status: {
          info: "#2563EB",
          success: "#16A34A",
          warning: "#F59E0B",
          danger: "#DC2626",
          neutral: "#6B7280",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
