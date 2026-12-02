import coreWebVitals from "eslint-config-next/core-web-vitals"
import typescript from "eslint-config-next/typescript"

const eslintConfig = [
  {
    // .agents, .claude, .codex e .impeccable traen scripts de herramientas, no código de la app.
    ignores: [".next/**", "node_modules/**", "out/**", ".agents/**", ".claude/**", ".codex/**", ".impeccable/**", "skills/**"],
  },
  ...coreWebVitals,
  ...typescript,
  {
    rules: {
      // Legacy effects across the codebase still call setState synchronously
      // inside effects. New code must derive state during render instead
      // (see components/sidebar.tsx / desempeno-pendientes.tsx for examples).
      "react-hooks/set-state-in-effect": "warn",
      // Un guion bajo marca lo que se descarta a propósito (p. ej. al quitar un campo con `...rest`).
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
    },
  },
  {
    // Vistas de impresión: <img> directo para que el logo salga al imprimir sin
    // depender del optimizador de next/image.
    files: ["components/**/*-print.tsx"],
    rules: {
      "@next/next/no-img-element": "off",
    },
  },
  {
    // Scripts de Node en CommonJS (se ejecutan con `node`, fuera de Next).
    files: ["scripts/**/*.js"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
]

export default eslintConfig
