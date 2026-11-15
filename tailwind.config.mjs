/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1.5rem",
      screens: {
        "2xl": "1680px",
      },
    },
    extend: {
      fontFamily: {
        sans: ['Geist', 'Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
        mono: ['"Geist Mono"', 'JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
        display: ['Geist', 'Inter', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      fontSize: {
        hero: ['clamp(3.25rem, 11.4vw, 15rem)', { lineHeight: '0.9', letterSpacing: '-0.045em' }],
        display: ['clamp(2.75rem, 6.4vw, 7.5rem)', { lineHeight: '0.92', letterSpacing: '-0.04em' }],
        title: ['clamp(2.25rem, 4.4vw, 4.75rem)', { lineHeight: '0.98', letterSpacing: '-0.035em' }],
        subtitle: ['clamp(1.5rem, 2.2vw, 2.25rem)', { lineHeight: '1.08', letterSpacing: '-0.02em' }],
        lead: ['clamp(1.0625rem, 1.2vw, 1.25rem)', { lineHeight: '1.5' }],
        label: ['0.75rem', { lineHeight: '1.2', letterSpacing: '0.06em' }],
      },
      letterSpacing: {
        tighter: '-0.05em',
        tight: '-0.025em',
        normal: '0',
        wide: '0.05em',
        wider: '0.1em',
        widest: '0.2em',
      },
      colors: {
        ink: {
          DEFAULT: "#0b0c0b",
          2: "#121312",
          3: "#1b1c1a",
        },
        line: {
          DEFAULT: "rgba(235, 233, 226, 0.12)",
          strong: "rgba(235, 233, 226, 0.24)",
        },
        bone: "#ebe9e2",
        mute: "#a3a199",
        dim: "#75736c",
        signal: {
          DEFAULT: "#ff5b1f",
          soft: "rgba(255, 91, 31, 0.14)",
        },
        border: "rgba(235, 233, 226, 0.12)",
        input: "rgba(235, 233, 226, 0.16)",
        ring: "#ff5b1f",
        background: "#0b0c0b",
        foreground: "#ebe9e2",
        primary: {
          DEFAULT: "#ff5b1f",
          foreground: "#0b0c0b",
        },
        secondary: {
          DEFAULT: "#121312",
          foreground: "#ebe9e2",
        },
        muted: {
          DEFAULT: "#1b1c1a",
          foreground: "#a3a199",
        },
        card: {
          DEFAULT: "#121312",
          foreground: "#ebe9e2",
        },
      },
      borderRadius: {
        DEFAULT: "0px",
        none: "0px",
        sm: "2px",
        md: "4px",
        lg: "6px",
        full: "9999px",
      },
      transitionTimingFunction: {
        'ease-out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
        'ease-out-quart': 'cubic-bezier(0.25, 1, 0.5, 1)',
        'ease-spring': 'cubic-bezier(0.34, 1.35, 0.64, 1)',
      },
    },
  },
  plugins: [],
};
