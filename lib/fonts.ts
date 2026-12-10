import { Bricolage_Grotesque, Sofia_Sans } from "next/font/google"

// Sofia Sans (SIL OFL): fuente base. Pesos 400 (texto), 500 (etiquetas) y 600 (títulos); el 700 lo
// usan los formatos impresos. next/font la descarga al compilar y la sirve la propia app.
const fontSans = Sofia_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
})

// Bricolage Grotesque (SIL OFL): opción de Ajustes › Apariencia. Variable con eje de ancho:
// globals.css la usa al 88%, donde mide 2% menos que Sofia Sans y los textos caben igual. Sin
// precarga: solo se descarga si alguien la elige. Inter sigue solo para impresiones ("Inter Print").
export const fontBricolage = Bricolage_Grotesque({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-bricolage",
  display: "swap",
  preload: false,
})

export default fontSans
