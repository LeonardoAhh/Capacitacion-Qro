import { Manrope, Sofia_Sans } from "next/font/google"

// Sofia Sans (SIL OFL): fuente base. Pesos 400 (texto), 500 (etiquetas) y 600 (títulos); el 700 lo
// usan los formatos impresos. next/font la descarga al compilar y la sirve la propia app.
const fontSans = Sofia_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
})

// Manrope (SIL OFL): opción de Ajustes › Apariencia. Sin precarga: solo se descarga si
// alguien la elige. Inter sigue solo para impresiones ("Inter Print", globals.css).
export const fontManrope = Manrope({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-manrope",
  display: "swap",
  preload: false,
})

export default fontSans
