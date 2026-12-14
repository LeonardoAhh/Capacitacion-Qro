import type { Config } from "tailwindcss"
import plugin from "tailwindcss/plugin"
import defaultTheme from "tailwindcss/defaultTheme"

// Automágicamente multiplicamos todos los espaciados en 'rem' por la variable --density-scale
const dynamicSpacing = Object.fromEntries(
  Object.entries(defaultTheme.spacing).map(([key, value]) => {
    if (typeof value === "string" && value.endsWith("rem")) {
      return [key, `calc(${value} * var(--density-scale, 1))`]
    }
    return [key, value]
  })
)

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./*.{js,ts,jsx,tsx,mdx}",
    "*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      spacing: dynamicSpacing,
      // La escala tipográfica vive en app/globals.css (@theme).
      screens: {
        xs: "480px",
      },
      fontFamily: {
        sans: ["var(--font-ui, var(--font-sans))"],
      },
      colors: {
        // ── Tokens base — sin <alpha-value> porque se usan como valores
        //    sólidos en border, outline, ring, etc. y rara vez con opacidad.
        border:     "hsl(var(--border))",
        input:      "hsl(var(--input))",
        ring:       "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",

        // ── Tokens semánticos — con <alpha-value> para habilitar
        //    slash-notation: bg-primary/10, text-primary/80, etc.
        primary: {
          DEFAULT:    "hsl(var(--primary) / <alpha-value>)",
          foreground: "hsl(var(--primary-foreground))",
          text:       "hsl(var(--primary-text) / <alpha-value>)",
          // Contenedor tonal de M3 Expressive (color-mix, sin canal alfa).
          container:  "var(--primary-container)",
          "container-hover": "var(--primary-container-hover)",
        },
        secondary: {
          DEFAULT:    "hsl(var(--secondary) / <alpha-value>)",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT:    "hsl(var(--destructive) / <alpha-value>)",
          foreground: "hsl(var(--destructive-foreground))",
        },
        // Hover y foco de filas y opciones: sólido, se ve igual sobre tarjeta, bandeja o barra lateral.
        "row-hover": "var(--row-hover)",
        muted: {
          DEFAULT:    "hsl(var(--muted) / <alpha-value>)",
          foreground: "hsl(var(--muted-foreground) / <alpha-value>)",
        },
        accent: {
          DEFAULT:    "hsl(var(--accent) / <alpha-value>)",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT:    "hsl(var(--popover) / <alpha-value>)",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT:    "hsl(var(--card) / <alpha-value>)",
          foreground: "hsl(var(--card-foreground))",
        },
        // Tono del espacio de trabajo (--workspace-tone, globals.css).
        workspace: "hsl(var(--workspace-tone) / <alpha-value>)",
        sidebar: {
          DEFAULT:    "hsl(var(--sidebar) / <alpha-value>)",
          foreground: "hsl(var(--sidebar-foreground))",
          primary:    "hsl(var(--sidebar-primary) / <alpha-value>)",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent:     "hsl(var(--sidebar-accent) / <alpha-value>)",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border:     "hsl(var(--sidebar-border))",
          ring:       "hsl(var(--sidebar-ring))",
        },

        // ── Tokens de estado — necesitan opacidad para badges y fondos sutiles
        //    bg-success/10, text-success, border-success/20, etc.
        success: {
          DEFAULT:    "hsl(var(--success) / <alpha-value>)",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT:    "hsl(var(--warning) / <alpha-value>)",
          foreground: "hsl(var(--warning-foreground))",
          deep:       "hsl(var(--warning-deep) / <alpha-value>)",
        },
        info: {
          DEFAULT:    "hsl(var(--info) / <alpha-value>)",
          foreground: "hsl(var(--info-foreground))",
        },

        // ── Tokens de chart — 12 tonos exclusivos para gráficas (sin repetir interfaz)
        chart: {
          "1": "hsl(var(--chart-1) / <alpha-value>)",
          "1-deep": "hsl(var(--chart-1-deep) / <alpha-value>)",
          "1-soft": "hsl(var(--chart-1-soft) / <alpha-value>)",
          "2": "hsl(var(--chart-2) / <alpha-value>)",
          "3": "hsl(var(--chart-3) / <alpha-value>)",
          "4": "hsl(var(--chart-4) / <alpha-value>)",
          "5": "hsl(var(--chart-5) / <alpha-value>)",
          "6": "hsl(var(--chart-6) / <alpha-value>)",
          "7": "hsl(var(--chart-7) / <alpha-value>)",
          "8": "hsl(var(--chart-8) / <alpha-value>)",
          "9": "hsl(var(--chart-9) / <alpha-value>)",
          "10": "hsl(var(--chart-10) / <alpha-value>)",
          "11": "hsl(var(--chart-11) / <alpha-value>)",
          "12": "hsl(var(--chart-12) / <alpha-value>)",
        },
      },
      borderRadius: {
        // Marcas de 16px o menos (casillas, puntos de leyenda, barras de progreso).
        sm: "var(--radius-mark)",
        md: "var(--radius-control)",
        lg: "var(--radius-panel)",
        xl: "var(--radius-card)",
        control: "var(--radius-control)",
        "control-pressed": "var(--radius-control-pressed)",
        card: "var(--radius-card)",
        panel: "var(--radius-panel)",
        avatar: "var(--radius-avatar)",
        full: "var(--radius-avatar)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to:   { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to:   { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up":   "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [
    plugin(function({ addVariant }) {
      // Agrega la variante 'compact:' para usar en las clases de Tailwind
      addVariant('compact', '.density-compact &')
    })
  ],
}

export default config
